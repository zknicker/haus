import { formatTaskTarget } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import { isAgentAllowedOn } from '../computer-access/agent-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, reposTable } from '../postgres/schema.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { requireTaskActor } from './task-actor.ts';
import { TaskInvariantError, TaskRefusalError } from './task-errors.ts';
import { prepareTaskCreatedEvent } from './task-events.ts';
import { requireStartOrigin } from './task-origin.ts';
import { readTask } from './task-read.ts';
import { chooseTaskSession } from './task-session-choice.ts';
import { assignStartIssue, readStartIssue } from './task-start-issue.ts';
import { insertStartedTask, readStartedByRequest, unfollowAsCaptain } from './task-start-record.ts';
import { autoTaskTitle } from './task-title.ts';
import type { TaskWriteResult } from './task-write-result.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

export interface TaskStartRequest {
    brief: string;
    issue?: string;
    machine?: string;
    model?: string;
    origin: { chatId: string; messageId: string } | null;
    repo?: { name: string; ref: string | null };
    requestId?: string;
    title?: string;
}

export interface StartCrewTaskInput {
    captainId: string;
    hold: (tx: Tx, chatId: string, start: TaskStartRequest) => Promise<unknown>;
    request: (tx: Tx) => Promise<TaskStartRequest>;
    runId: string;
    serverId: string;
    targetChatId: string | null;
}

export async function startCrewTask(
    db: HausDatabase,
    deps: { agentDelivery: AgentDelivery; catalog: AgentModelCatalog },
    input: StartCrewTaskInput
) {
    return await db.transaction(async (tx) => {
        const { serverId } = input;
        await lockServerRow(tx, serverId);
        const starter = { agentId: input.captainId, kind: 'agent' } as const;
        await requireTaskActor(tx, serverId, starter);
        const captain = await requireCaptain(tx, input);
        const start = await input.request(tx);
        const repeated = await readStartedByRequest(tx, {
            requestId: start.requestId,
            serverId,
            starter,
        });
        if (repeated) {
            return {
                kind: 'started',
                result: await startedResult(tx, serverId, repeated),
            } as const;
        }
        const held = input.targetChatId ? await input.hold(tx, input.targetChatId, start) : null;
        if (held) {
            return { held, kind: 'held' } as const;
        }
        const issue = start.issue
            ? await readStartIssue(tx, {
                  captainId: captain.id,
                  code: start.issue,
                  homeProjectId: captain.homeProjectId,
                  serverId,
              })
            : null;
        const origin = start.origin
            ? await requireStartOrigin(tx, { ...start.origin, serverId })
            : null;
        const session = await chooseTaskSession(tx, deps.catalog, {
            captain,
            ...(start.machine === undefined ? {} : { machine: { name: start.machine } }),
            ...(start.model === undefined ? {} : { model: start.model }),
            projectId: captain.homeProjectId,
            serverId,
        });
        if (!(await isAgentAllowedOn(tx, { ...session, agentId: captain.id, serverId }))) {
            throw new TaskInvariantError(
                'That Machine is Private and is not your Machine, so no Task started. Its attacher can make it Shared in Settings → Devices.'
            );
        }
        const repo = start.repo ? await requireServerRepo(tx, serverId, start.repo) : null;
        const record = await insertStartedTask(tx, {
            captainId: captain.id,
            origin,
            projectId: captain.homeProjectId,
            repo,
            requestId: start.requestId ?? null,
            serverId,
            session,
            starter,
            title: start.title ?? autoTaskTitle(start.brief),
            titleCustom: start.title !== undefined,
        });
        const brief = await sendAgentMessage(
            tx,
            {
                agentId: captain.id,
                attachmentIds: [],
                chatId: record.chatId,
                completesReply: false,
                content: start.brief,
                nonce: `task-brief:${record.taskId}`,
                runId: input.runId,
                serverId,
                target: formatTaskTarget(record.shortId),
            },
            deps.agentDelivery
        );
        await unfollowAsCaptain(tx, { captainId: captain.id, chatId: record.chatId, serverId });
        const issueEvents = issue
            ? await assignStartIssue(tx, issue, { captainId: captain.id, taskId: record.taskId })
            : [];
        const started = await startedResult(tx, serverId, record.taskId);
        const result: TaskWriteResult = {
            ...started,
            events: [...started.events, ...brief.events, ...issueEvents],
            wakes: brief.wakes,
        };
        return { kind: 'started', result } as const;
    });
}

export async function startedResult(tx: Tx, serverId: string, taskId: string) {
    const task = await readTask(tx, serverId, taskId);
    const result: TaskWriteResult = { events: [prepareTaskCreatedEvent(task)], task, wakes: [] };
    return result;
}

async function requireCaptain(tx: Tx, input: { captainId: string; serverId: string }) {
    const [captain] = await tx
        .select({
            crewComputerId: agentsTable.crewComputerId,
            crewModel: agentsTable.crewModel,
            desiredModelId: agentsTable.desiredModelId,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
            handle: agentsTable.handle,
            homeProjectId: agentsTable.homeProjectId,
            id: agentsTable.id,
            kind: agentsTable.kind,
        })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.captainId)))
        .limit(1);
    if (captain?.kind !== 'captain') {
        throw new TaskRefusalError(
            'TASK_START_NOT_CAPTAIN',
            'Tasks never start Tasks. Ask your Captain to start one.'
        );
    }
    if (!captain.homeProjectId) {
        throw new TaskInvariantError('You have no home Project to start a Task in.');
    }
    return { ...captain, homeProjectId: captain.homeProjectId };
}

async function requireServerRepo(
    tx: Tx,
    serverId: string,
    repo: { name: string; ref: string | null }
) {
    const [known] = await tx
        .select({ repository: reposTable.repository })
        .from(reposTable)
        .where(and(eq(reposTable.serverId, serverId), eq(reposTable.repository, repo.name)))
        .limit(1);
    if (!known) {
        throw new TaskInvariantError(
            `${repo.name} is not one of this Server's repos, so no Task started. haus repo list names them.`
        );
    }
    return repo;
}
