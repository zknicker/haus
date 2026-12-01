import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { taskStartDraftsTable } from '../postgres/schema.ts';
import { TaskRefusalError } from './task-errors.ts';
import type { StartCrewTaskInput } from './task-start.ts';

const draftTtlMs = 10 * 60 * 1000;

/** What a Captain asked to start: the brief and every start flag, resolved. */
export type TaskStartRequest = Pick<
    StartCrewTaskInput,
    'brief' | 'issue' | 'machine' | 'model' | 'origin' | 'repo' | 'requestId' | 'title'
>;

/** One Captain session's draft slot in one target chat. */
export interface TaskStartDraftKey {
    agentId: string;
    chatId: string;
    serverId: string;
    sessionGeneration: number;
}

/**
 * Saves a held start, replacing any earlier draft for the chat. A start without a request id
 * gets one here, so starting the draft twice returns one Task.
 */
export async function saveTaskStartDraft(
    db: Pick<HausDatabase, 'insert'>,
    key: TaskStartDraftKey,
    start: TaskStartRequest
) {
    const fields = {
        brief: start.brief,
        issue: start.issue ?? null,
        machine: start.machine ?? null,
        model: start.model ?? null,
        originMessageId: start.origin?.messageId ?? null,
        repo: start.repo?.name ?? null,
        repoRef: start.repo?.ref ?? null,
        requestId: start.requestId ?? createOpaqueId('tsr'),
        savedAt: new Date(),
        title: start.title ?? null,
    };
    await db
        .insert(taskStartDraftsTable)
        .values({ ...key, ...fields })
        .onConflictDoUpdate({
            set: fields,
            target: [
                taskStartDraftsTable.serverId,
                taskStartDraftsTable.agentId,
                taskStartDraftsTable.sessionGeneration,
                taskStartDraftsTable.chatId,
            ],
        });
}

export async function clearTaskStartDraft(
    db: Pick<HausDatabase, 'delete'>,
    key: TaskStartDraftKey
) {
    await db.delete(taskStartDraftsTable).where(draftWhere(key));
}

/** The saved start for `--send-draft`, or a refusal when none is saved or it expired. */
export async function requireTaskStartDraft(db: HausDatabase, key: TaskStartDraftKey) {
    const [draft] = await db.select().from(taskStartDraftsTable).where(draftWhere(key)).limit(1);
    if (!draft || Date.now() - draft.savedAt.getTime() >= draftTtlMs) {
        await clearTaskStartDraft(db, key);
        throw new TaskRefusalError(
            'TASK_START_DRAFT_NOT_FOUND',
            'No held Task start is saved for that target. A saved start lasts 10 minutes and clears once a start there goes through.'
        );
    }
    const start: TaskStartRequest = {
        brief: draft.brief,
        ...(draft.issue === null ? {} : { issue: draft.issue }),
        ...(draft.machine === null ? {} : { machine: draft.machine }),
        ...(draft.model === null ? {} : { model: draft.model }),
        origin: draft.originMessageId
            ? { chatId: draft.chatId, messageId: draft.originMessageId }
            : null,
        ...(draft.repo === null ? {} : { repo: { name: draft.repo, ref: draft.repoRef } }),
        requestId: draft.requestId,
        ...(draft.title === null ? {} : { title: draft.title }),
    };
    return start;
}

function draftWhere(key: TaskStartDraftKey) {
    return and(
        eq(taskStartDraftsTable.serverId, key.serverId),
        eq(taskStartDraftsTable.agentId, key.agentId),
        eq(taskStartDraftsTable.sessionGeneration, key.sessionGeneration),
        eq(taskStartDraftsTable.chatId, key.chatId)
    );
}
