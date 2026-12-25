import type { TaskStartInput } from '@haus/api';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { sendChatMessage } from '../chats/send-message.ts';
import { personMayStartTaskOn } from '../computer-access/task-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { memberTaskActor, requireTaskActor } from './task-actor.ts';
import { requireStartCaptain } from './task-captain.ts';
import { TaskInvariantError } from './task-errors.ts';
import { requireStartOrigin } from './task-origin.ts';
import { requireFilingProject } from './task-project.ts';
import { chooseTaskSession } from './task-session-choice.ts';
import { moveStartAttachments, requireStartAttachments } from './task-start-attachments.ts';
import {
    insertStartedTask,
    readStartedByRequest,
    requireServerRepo,
    unfollowAsCaptain,
} from './task-start-record.ts';
import { startedResult } from './task-start.ts';
import { autoTaskTitle } from './task-title.ts';
import type { TaskWriteResult } from './task-write-result.ts';

export async function startPersonTask(
    db: HausDatabase,
    deps: { agentDelivery: AgentDelivery; catalog: AgentModelCatalog },
    member: HausUser | null,
    input: TaskStartInput
) {
    const starter = memberTaskActor(member);
    return await db.transaction(async (tx) => {
        const { serverId } = input;
        await lockServerRow(tx, serverId);
        await requireTaskActor(tx, serverId, starter);
        const repeated = await readStartedByRequest(tx, { ...input, starter });
        if (repeated) {
            return await startedResult(tx, serverId, repeated);
        }
        const project = await requireFilingProject(tx, input);
        const captainId = input.captainId
            ? await requireStartCaptain(tx, { captainId: input.captainId, serverId })
            : null;
        const origin = input.origin
            ? await requireStartOrigin(tx, { ...input.origin, serverId })
            : null;
        const session = await chooseTaskSession(tx, deps.catalog, {
            captain: null,
            ...(input.computerId === undefined
                ? {}
                : { machine: { computerId: input.computerId } }),
            model: input.model,
            projectId: project.projectId,
            ...(input.reasoningEffort === undefined
                ? {}
                : { reasoningEffort: input.reasoningEffort }),
            serverId,
        });
        await requireStarterMachine(tx, {
            computerId: session.computerId,
            serverId,
            userId: starter.kind === 'user' ? starter.userId : '',
        });
        const repo = input.repo
            ? await requireServerRepo(tx, serverId, { name: input.repo, ref: input.ref ?? null })
            : null;
        const attachments = await requireStartAttachments(tx, member, {
            attachmentIds: input.attachmentIds,
            projectId: project.projectId,
            serverId,
        });
        const record = await insertStartedTask(tx, {
            captainId,
            origin,
            projectId: project.projectId,
            repo,
            requestId: input.requestId,
            serverId,
            session,
            starter,
            title: input.title ?? autoTaskTitle(input.prompt || (attachments[0]?.filename ?? '')),
            titleCustom: input.title !== undefined,
        });
        if (captainId) {
            await unfollowAsCaptain(tx, { captainId, chatId: record.chatId, serverId });
        }
        const attachmentIds = attachments.map((attachment) => attachment.id);
        await moveStartAttachments(tx, { attachmentIds, chatId: record.chatId, serverId });
        const prompt = await sendChatMessage(
            tx,
            member,
            {
                attachmentIds,
                chatId: record.chatId,
                content: input.prompt,
                delivery: 'steer',
                nonce: `task-prompt:${record.taskId}`,
                serverId,
            },
            deps.agentDelivery
        );
        const started = await startedResult(tx, serverId, record.taskId);
        const result: TaskWriteResult = {
            ...started,
            events: [...started.events, ...prompt.events],
            wakes: prompt.wakes,
        };
        return result;
    });
}

async function requireStarterMachine(
    tx: HausDatabase,
    input: { computerId: string; serverId: string; userId: string }
) {
    if (!(await personMayStartTaskOn(tx, input))) {
        throw new TaskInvariantError(
            'You can start a Task only on a Device you attached, or one that is Shared.'
        );
    }
}
