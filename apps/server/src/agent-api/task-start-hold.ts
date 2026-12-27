import type { AgentTaskStartInput } from '@haus/api';
import { readAgentSessionGeneration } from '../agent-delivery/cursors.ts';
import { requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    clearTaskStartDraft,
    requireTaskStartDraft,
    saveTaskStartDraft,
} from '../tasks/task-start-draft.ts';
import type { TaskStartRequest } from '../tasks/task-start.ts';
import { resolveAgentMessage } from './message-read.ts';
import { targetForChat } from './message-view.ts';
import { resolveAgentTarget } from './resolve-target.ts';
import { readFreshnessHold } from './send-hold.ts';

export async function resolveTaskStartRequest(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentTaskStartInput
) {
    if (input.sendDraft) {
        const targetChatId = await resolveStartTarget(db, runner, input.target);
        const request = async (tx: HausDatabase) =>
            await requireTaskStartDraft(tx, await draftKey(tx, runner, targetChatId));
        return { request, targetChatId };
    }
    const targetChatId = input.target ? await resolveStartTarget(db, runner, input.target) : null;
    const origin =
        input.from && targetChatId
            ? {
                  chatId: targetChatId,
                  messageId: (await resolveAgentMessage(db, runner, input.from)).id,
              }
            : null;
    const start: TaskStartRequest = {
        brief: input.brief ?? '',
        ...(input.issue === undefined ? {} : { issue: input.issue }),
        ...(input.machine === undefined ? {} : { machine: input.machine }),
        ...(input.model === undefined ? {} : { model: input.model }),
        origin,
        ...(input.repo === undefined
            ? {}
            : {
                  repo: input.repo === null ? null : { name: input.repo, ref: input.ref ?? null },
              }),
        ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
        ...(input.title === undefined ? {} : { title: input.title }),
    };
    return { request: () => Promise.resolve(start), targetChatId };
}

export async function holdTaskStart(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    start: TaskStartRequest
) {
    const held = await readFreshnessHold(db, runner, chatId);
    const key = await draftKey(db, runner, chatId);
    if (held) {
        await saveTaskStartDraft(db, key, start);
    } else {
        await clearTaskStartDraft(db, key);
    }
    return held ? { ...held, target: await targetForChat(db, runner.serverId, chatId) } : null;
}

async function resolveStartTarget(db: HausDatabase, runner: ResolvedRunner, target: string) {
    const chatId = await resolveAgentTarget(db, runner, target);
    await requireAgentPostsInLane(db, {
        agentId: runner.agentId,
        chatId,
        serverId: runner.serverId,
    });
    return chatId;
}

async function draftKey(db: HausDatabase, runner: ResolvedRunner, chatId: string) {
    return {
        agentId: runner.agentId,
        chatId,
        serverId: runner.serverId,
        sessionGeneration: await readAgentSessionGeneration(db, runner.agentId),
    };
}
