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
export function browserRoutes(db: Pick<HausDatabase, 'select'>, serverId: string) {
    return db
        .select({ domain: browserRoutesTable.domain, computerId: browserRoutesTable.computerId })
        .from(browserRoutesTable)
        .where(eq(browserRoutesTable.serverId, serverId))
        .orderBy(browserRoutesTable.domain);
}
type Rules = Awaited<ReturnType<typeof browserRoutes>>;
export function browserPolicy(rules: Rules, computerId: string) {
    return {
        type: 'browser-policy' as const,
        blockedDomains: rules
            .filter((rule) => rule.computerId !== computerId)
            .map((rule) => rule.domain),
    };
}
interface Request {
    serverId: string;
    frame: InvocationRequestFrame;
    browsers: AppBrowsers;
    home: string | null;
}

export async function shareForRun(
    db: HausDatabase,
    { serverId, frame, browsers }: Omit<Request, 'home'>
) {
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

function siteRule(args: string[], rules: Rules) {
    if (!['open', 'goto', 'navigate', 'visit', 'go', 'tab'].includes(args[0] ?? '')) {
        return;
    }
    for (const arg of args.slice(1)) {
        const hostname = URL.parse(arg)?.hostname || URL.parse('https://' + arg)?.hostname;
        const host = hostname?.toLowerCase().replace(/\.+$/u, '');
        const match = rules.find(({ domain }) => host === domain || host?.endsWith('.' + domain));
        if (match) {
            return match;
        }
    }
}
export async function toolTarget(db: HausDatabase, input: Request) {
    const { frame, home, serverId } = input;
    const requested = frame.computer;
    if (frame.operation.kind !== 'browser') {
        return resolveInvocationTarget(db, { home, requested, serverId });
    }
    const rules = await browserRoutes(db, serverId);
    const rule = siteRule(frame.operation.args, rules);
    const local = requested === 'Haus browser';
    if (requested && !local) {
        const picked = await resolveInvocationTarget(db, { home, requested, serverId });
        if (rule && picked.kind === 'computer' && picked.computerId !== rule.computerId) {
            return { kind: 'blocked' as const, computerId: picked.computerId };
        }
        return picked;
    }
    const { args } = frame.operation;
    if (rule) {
        return { kind: 'computer' as const, computerId: rule.computerId };
    }
    return defaultTarget(db, input, args, rules, local);
}

async function defaultTarget(
    db: HausDatabase,
    input: Request,
    args: string[],
    rules: Rules,
    local: boolean
) {
    const opening =
        ['open', 'goto', 'navigate', 'visit', 'go'].includes(args[0] ?? '') ||
        (args[0] === 'tab' && args[1] === 'new');
    const prior = opening ? null : await precedingBrowser(db, input);
    if (!local && !prior?.app) {
        return { kind: 'computer' as const, computerId: prior?.computer ?? input.home };
    }
    const host = await shareForRun(db, input);
    if (
        host &&
        (!prior?.app || host.id === prior.app) &&
        JSON.stringify(host.domains) === JSON.stringify(rules.map((rule) => rule.domain))
    ) {
        return { kind: 'app' as const, computerId: host.id };
    }
    return { kind: 'computer' as const, computerId: null };
}
