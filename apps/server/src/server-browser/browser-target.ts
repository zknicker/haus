import type { InvocationRequestFrame } from '@haus/api';
import { and, desc, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { resolveInvocationTarget } from '../agent-invocations/invocation-target.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInvocationsTable as calls,
    agentRunTriggersTable as runs,
    browserRoutesTable,
    chatMessagesTable as messages,
    chatsTable as chats,
    serverMembershipsTable as members,
    tasksTable as tasks,
} from '../postgres/schema.ts';
import type { AppBrowsers } from './app-browsers.ts';

export function appTarget(id: string) {
    return id.startsWith('brw_');
}
export async function browserRoute(db: HausDatabase, input: { serverId: string; agentId: string }) {
    const [route] = await db
        .select()
        .from(browserRoutesTable)
        .where(
            and(
                eq(browserRoutesTable.serverId, input.serverId),
                eq(browserRoutesTable.agentId, input.agentId)
            )
        );
    return route ?? null;
}
interface Request {
    serverId: string;
    frame: InvocationRequestFrame;
    browsers: AppBrowsers;
    home: string | null;
}

async function shareForRun(db: HausDatabase, { serverId, frame, browsers }: Request) {
    const { agentId, runId } = frame;
    const [request] = await db
        .select({ userId: members.userId })
        .from(runs)
        .innerJoin(
            messages,
            and(
                eq(messages.serverId, runs.serverId),
                eq(messages.chatId, runs.chatId),
                eq(messages.id, runs.workId)
            )
        )
        .innerJoin(
            members,
            and(
                eq(members.serverId, runs.serverId),
                eq(members.userId, messages.authorUserId),
                isNull(members.revokedAt)
            )
        )
        .innerJoin(
            chats,
            and(
                eq(chats.serverId, runs.serverId),
                eq(chats.id, runs.chatId),
                isNull(chats.deletedAt),
                isNull(chats.archivedAt)
            )
        )
        .leftJoin(
            tasks,
            and(
                eq(tasks.serverId, serverId),
                eq(tasks.chatId, runs.chatId),
                isNull(tasks.archivedAt)
            )
        )
        .where(
            and(
                eq(runs.serverId, serverId),
                eq(runs.agentId, agentId),
                eq(runs.runId, runId),
                eq(runs.source, 'human'),
                or(eq(chats.captainAgentId, agentId), eq(tasks.agentId, agentId))
            )
        )
        .limit(1);
    return request && browsers.find(serverId, agentId, request.userId);
}

async function precedingBrowser(db: HausDatabase, { frame, serverId }: Request) {
    const [last] = await db
        .select({ app: calls.appBrowserId, computer: calls.computerId })
        .from(calls)
        .where(
            and(
                eq(calls.serverId, serverId),
                eq(calls.agentId, frame.agentId),
                eq(calls.runId, frame.runId),
                eq(calls.operationKind, 'browser'),
                isNull(calls.refusal),
                or(isNotNull(calls.computerId), isNotNull(calls.appBrowserId))
            )
        )
        .orderBy(desc(calls.requestedAt))
        .limit(1);
    return last;
}

function protectedOpen(args: string[], domains: string[]) {
    if (!['open', 'goto', 'navigate', 'tab'].includes(args[0] ?? '')) {
        return false;
    }
    return args.some((arg) => {
        const host = URL.parse(arg)?.hostname.toLowerCase().replace(/\.+$/u, '');
        return host && domains.some((domain) => host === domain || host.endsWith('.' + domain));
    });
}

export async function toolTarget(db: HausDatabase, input: Request) {
    const { frame, home, serverId } = input;
    const requested = frame.computer;
    if (frame.operation.kind !== 'browser') {
        return resolveInvocationTarget(db, { home, requested, serverId });
    }
    const rule = await browserRoute(db, { agentId: frame.agentId, serverId });
    const local = requested === 'Haus browser';
    if (requested && !local) {
        const picked = await resolveInvocationTarget(db, { home, requested, serverId });
        if (rule && picked.kind === 'computer' && picked.computerId !== rule.computerId) {
            return { kind: 'blocked' as const, computerId: picked.computerId };
        }
        return picked;
    }
    const { args } = frame.operation;
    if (rule && protectedOpen(args, rule.domains)) {
        return { kind: 'computer' as const, computerId: rule.computerId };
    }
    return defaultBrowser(db, input, args, rule, local);
}
async function defaultBrowser(
    db: HausDatabase,
    input: Request,
    args: string[],
    rule: Awaited<ReturnType<typeof browserRoute>>,
    local: boolean
) {
    const prior = await precedingBrowser(db, input);
    const host = await shareForRun(db, input);
    if (!local && prior?.app && host?.id !== prior.app) {
        return { kind: 'computer' as const, computerId: null };
    }
    if (rule && prior?.computer && !['open', 'goto', 'navigate'].includes(args[0] ?? '')) {
        return {
            kind: 'computer' as const,
            computerId: prior.computer === rule.computerId ? rule.computerId : null,
        };
    }
    if (host && JSON.stringify(host.domains) === JSON.stringify(rule?.domains ?? [])) {
        return { kind: 'app' as const, computerId: host.id };
    }
    return {
        kind: 'computer' as const,
        computerId: local ? null : (rule?.computerId ?? input.home),
    };
}
