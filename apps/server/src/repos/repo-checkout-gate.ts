import type {
    DispatchKey,
    InvocationOperation,
    InvocationResultFrame,
    RepoCheckoutSession,
    RepoCheckoutSource,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { recordGateRefusal } from '../agent-invocations/invocation-store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, tasksTable } from '../postgres/schema.ts';
import { isRepoOnServer, readRepoFolder } from './repo-folder-read.ts';

type AnswerKey = DispatchKey & { agentId: string };

export async function gateRepoCheckout(
    db: HausDatabase,
    input: {
        computerId: string | null;
        invocationId: string;
        key: AnswerKey;
        operation: InvocationOperation;
        serverId: string;
    }
) {
    const { operation } = input;
    if (operation.kind !== 'repo-checkout' || input.computerId === null) {
        return { kind: 'forward' as const, operation };
    }
    const scope = { computerId: input.computerId, serverId: input.serverId };
    const { repository } = operation;
    if (!(await isRepoOnServer(db, { repository, serverId: input.serverId }))) {
        const outcome = await recordGateRefusal(db, input.invocationId);
        const text = `${repository} is not one of this Server's repos, so \`haus repo checkout\` can't make a worktree of it. \`haus repo list\` names them; an Owner or Admin adds a repo under Haus → GitHub.`;
        return outcome
            ? { answer: refusalFrame(input, outcome, text), kind: 'refused' as const }
            : { answer: null, kind: 'refused' as const };
    }
    const folder = await readRepoFolder(db, { ...scope, repository });
    const source: RepoCheckoutSource = folder
        ? { kind: 'folder', path: folder.path }
        : { kind: 'clone', reposFolder: await readReposFolder(db, scope) };
    return {
        kind: 'forward' as const,
        operation: {
            kind: operation.kind,
            ref: operation.ref,
            repository,
            session: await readCheckoutSession(db, {
                agentId: input.key.agentId,
                serverId: input.serverId,
            }),
            source,
        } satisfies InvocationOperation,
    };
}

async function readCheckoutSession(db: HausDatabase, scope: { agentId: string; serverId: string }) {
    const [task] = await db
        .select({ shortId: tasksTable.shortId, title: tasksTable.title })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, scope.serverId), eq(tasksTable.agentId, scope.agentId)))
        .limit(1);
    const session: RepoCheckoutSession = task
        ? { kind: 'task', shortId: task.shortId, title: task.title }
        : { kind: 'captain' };
    return session;
}

async function readReposFolder(db: HausDatabase, scope: { computerId: string; serverId: string }) {
    const [computer] = await db
        .select({ reposFolder: computersTable.reposFolder })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, scope.serverId),
                eq(computersTable.id, scope.computerId)
            )
        )
        .limit(1);
    return computer?.reposFolder ?? null;
}

function refusalFrame(
    input: { invocationId: string; key: AnswerKey },
    outcome: 'failed' | 'offline',
    text: string
) {
    const answer: InvocationResultFrame = {
        agentId: input.key.agentId,
        invocationId: input.invocationId,
        outcome,
        output: { kind: 'text', text },
        runId: input.key.runId,
        seq: input.key.seq,
        toolCallId: input.key.toolCallId,
        truncated: false,
        type: 'invocation-result',
    };
    return answer;
}
