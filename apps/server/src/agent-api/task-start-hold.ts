import type { AgentTaskStartInput } from '@haus/api';
import { readAgentSessionGeneration } from '../agent-delivery/cursors.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    clearTaskStartDraft,
    requireTaskStartDraft,
    saveTaskStartDraft,
    type TaskStartRequest,
} from '../tasks/task-start-draft.ts';
import { resolveAgentMessage } from './message-read.ts';
import { resolveAgentTarget } from './resolve-target.ts';
import { readFreshnessHold } from './send-hold.ts';

/** The start a request names: its own brief and flags, or the draft a hold saved in `target`. */
export async function resolveTaskStartRequest(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentTaskStartInput
) {
    if (input.sendDraft) {
        const targetChatId = await resolveAgentTarget(db, runner, input.target);
        const key = await draftKey(db, runner, targetChatId);
        return { start: await requireTaskStartDraft(db, key), targetChatId };
    }
    const targetChatId = input.target ? await resolveAgentTarget(db, runner, input.target) : null;
    const origin =
        input.from && targetChatId
            ? {
                  chatId: targetChatId,
                  messageId: (await resolveAgentMessage(db, runner, input.from)).id,
              }
            : null;
    const start: TaskStartRequest = {
        brief: input.brief,
        ...(input.issue === undefined ? {} : { issue: input.issue }),
        ...(input.machine === undefined ? {} : { machine: input.machine }),
        ...(input.model === undefined ? {} : { model: input.model }),
        origin,
        ...(input.repo === undefined ? {} : { repo: { name: input.repo, ref: input.ref ?? null } }),
        ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
        ...(input.title === undefined ? {} : { title: input.title }),
    };
    return { start, targetChatId };
}

/**
 * The start's freshness hold in its target chat. A held start is saved as that chat's draft; a
 * start that passes clears it, and rolls the clear back with everything else if it then fails.
 */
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
    return held;
}

async function draftKey(db: HausDatabase, runner: ResolvedRunner, chatId: string) {
    return {
        agentId: runner.agentId,
        chatId,
        serverId: runner.serverId,
        sessionGeneration: await readAgentSessionGeneration(db, runner.agentId),
    };
}
