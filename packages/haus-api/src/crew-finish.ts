import * as z from 'zod';
import { turnFailureReasonMaxChars } from './agent-turn-summary.ts';
import { idSchema } from './chat-contract-primitives.ts';
import { issueCodeSchema } from './issue.ts';
import { taskShortIdSchema } from './task-short-id.ts';
import { taskTitleSchema } from './task.ts';

/** Most crew finishes one Captain run or busy notice carries; the rest wait for the next run. */
export const crewFinishBatchLimit = 50;

/** Maximum folded characters carried in a crew finish's non-consuming latest-message preview. */
export const crewFinishPreviewMaxChars = 500;

const crewFinishTaskFields = {
    id: idSchema,
    issueCodes: z.array(issueCodeSchema).max(20),
    taskShortId: taskShortIdSchema,
    title: taskTitleSchema,
};

/**
 * One ending of a Task, for the agent it reports to: a turn that settled (`finished`, `failed`),
 * a pull request that merged, or the Task being archived. It names the Task, with the codes of
 * the Issues it works.
 *
 * A turn goes to the Task's Captain, else the parent Task that started it, and optionally carries
 * a bounded non-consuming preview of the Task's latest message from that turn (which does not mark
 * the Task chat read). `merged` and `archived` go to the Captain only.
 *
 * `id` is its inbox identity: `crew-finish:<taskId>:<runId>`,
 * `crew-finish:<taskId>:merged:<pullRequest>` or `crew-finish:<taskId>:archived:<version>`.
 */
export const crewFinishSchema = z.discriminatedUnion('ending', [
    z
        .object({
            ...crewFinishTaskFields,
            ending: z.enum(['finished', 'failed']),
            latestMessage: z.string().max(crewFinishPreviewMaxChars).optional(),
            latestMessageTruncated: z.boolean().optional(),
            messageCount: z.number().int().nonnegative().optional(),
            /** Why the Task could not begin, when its starting repo did not open. */
            reason: z.string().min(1).max(turnFailureReasonMaxChars).optional(),
        })
        .strict(),
    z
        .object({
            ...crewFinishTaskFields,
            ending: z.literal('merged'),
            /** `owner/name#12`. */
            pullRequest: z.string().min(1).max(300),
        })
        .strict(),
    z
        .object({
            ...crewFinishTaskFields,
            /** `@handle`, or `task:<shortId>` for a Task's own agent; null for a person with no handle. */
            by: z.string().min(1).max(128).nullable(),
            ending: z.literal('archived'),
        })
        .strict(),
]);

export type CrewFinish = z.infer<typeof crewFinishSchema>;

export const crewFinishesSchema = z.array(crewFinishSchema).min(1).max(crewFinishBatchLimit);

/** What a busy Captain hears: a count of its crew's queued finishes. */
export const crewFinishesNoticeSchema = z
    .object({
        ids: z.array(idSchema).min(1).max(crewFinishBatchLimit),
        total: z.number().int().positive(),
    })
    .strict();

export type CrewFinishesNotice = z.infer<typeof crewFinishesNoticeSchema>;
