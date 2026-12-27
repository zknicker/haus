import { formatTaskTarget, taskBriefNonce } from '@haus/api';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import { isAgentAllowedOn } from '../computer-access/agent-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { requireTaskActor } from './task-actor.ts';
import { TaskInvariantError } from './task-errors.ts';
import { prepareTaskCreatedEvent } from './task-events.ts';
import { readTask } from './task-read.ts';
import { chooseTaskSession } from './task-session-choice.ts';
import { assignStartIssue, readStartIssue } from './task-start-issue.ts';
import {
    insertStartedTask,
    readStartedByRequest,
    requireServerRepo,
    unfollowAsCaptain,
} from './task-start-record.ts';
import { resolveTaskStarter } from './task-starter.ts';
import { autoTaskTitle } from './task-title.ts';
import type { TaskWriteResult } from './task-write-result.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

export interface TaskStartRequest {
    brief: string;
    issue?: string;
    machine?: string;
    model?: string;
    origin: { chatId: string; messageId: string } | null;
    repo?: { name: string; ref: string | null } | null;
    requestId?: string;
    title?: string;
}

export interface StartCrewTaskInput {
    agentId: string;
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
        const starter = { agentId: input.agentId, kind: 'agent' } as const;
        await requireTaskActor(tx, serverId, starter);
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
        const {
            agent,
            captainId,
            projectId,
            origin,
            repo: requestedRepo,
        } = await resolveTaskStarter(tx, input, start);
        const target = input.targetChatId ?? (captainId ? null : origin?.chatId);
        const held = target ? await input.hold(tx, target, start) : null;
        if (held) {
            return { held, kind: 'held' } as const;
        }
        const issue = start.issue
            ? await readStartIssue(tx, {
                  hasBrief: Boolean(start.brief),
                  code: start.issue,
                  homeProjectId: projectId,
                  serverId,
              })
            : null;
        const session = await chooseTaskSession(tx, deps.catalog, {
            captain: agent,
            ...(start.machine === undefined ? {} : { machine: { name: start.machine } }),
            ...(start.model === undefined ? {} : { model: start.model }),
            projectId,
            serverId,
        });
        if (!(await isAgentAllowedOn(tx, { ...session, agentId: agent.id, serverId }))) {
            throw new TaskInvariantError(
                'That Machine is Private and is not your Machine, so no Task started. Its attacher can make it Shared in Settings → Devices.'
            );
        }
        const repo = requestedRepo ? await requireServerRepo(tx, serverId, requestedRepo) : null;
        const record = await insertStartedTask(tx, {
            captainId,
            origin,
            projectId,
            repo,
            requestId: start.requestId ?? null,
            serverId,
            session,
            starter,
            title: start.title ?? autoTaskTitle(issue?.title ?? start.brief),
            titleCustom: start.title !== undefined || issue !== null,
        });
        const brief = start.brief
            ? await sendAgentMessage(
                  tx,
                  {
                      agentId: agent.id,
                      attachmentIds: [],
                      chatId: record.chatId,
                      completesReply: false,
                      content: start.brief,
                      nonce: taskBriefNonce(record.taskId),
                      runId: input.runId,
                      serverId,
                      target: formatTaskTarget(record.shortId),
                  },
                  deps.agentDelivery
              )
            : { events: [], wakes: [] };
        await unfollowAsCaptain(tx, { captainId: agent.id, chatId: record.chatId, serverId });
        const assignment = issue
            ? await assignStartIssue(tx, issue, {
                  captainId: agent.id,
                  taskId: record.taskId,
                  hasBrief: Boolean(start.brief),
              })
            : { events: [], wakes: [] };
        const started = await startedResult(tx, serverId, record.taskId);
        const result: TaskWriteResult = {
            ...started,
            events: [...started.events, ...brief.events, ...assignment.events],
            wakes: [...brief.wakes, ...assignment.wakes],
        };
        return { kind: 'started', result } as const;
    });
}

export async function startedResult(tx: Tx, serverId: string, taskId: string) {
    const task = await readTask(tx, serverId, taskId);
    const result: TaskWriteResult = { events: [prepareTaskCreatedEvent(task)], task, wakes: [] };
    return result;
}
