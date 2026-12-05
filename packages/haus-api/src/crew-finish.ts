import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { issueCodeSchema } from './issue.ts';
import { taskShortIdSchema } from './task-short-id.ts';
import { taskTitleSchema } from './task.ts';

/** Most crew finishes one Captain run or busy notice carries; the rest wait for the next run. */
export const crewFinishBatchLimit = 50;

/** Maximum folded characters carried in a crew finish's non-consuming latest-message preview. */
export const crewFinishPreviewMaxChars = 500;

/** How a crew Task's turn ended: it settled, or it failed. */
export const crewFinishEndings = ['finished', 'failed'] as const;
export const crewFinishEndingSchema = z.enum(crewFinishEndings);
export type CrewFinishEnding = z.infer<typeof crewFinishEndingSchema>;

/**
 * One crew Task turn that settled, for its Captain (specs/inbox.md#crew-finishes). It names the
 * Task, with the codes of the Issues it works, and optionally carries a bounded non-consuming
 * preview of the Task's latest message from that turn (which does not mark the Task chat read).
 * `id` is its inbox identity, `crew-finish:<taskId>:<runId>`.
 */
export const crewFinishSchema = z
    .object({
        ending: crewFinishEndingSchema,
        id: idSchema,
        issueCodes: z.array(issueCodeSchema).max(20),
        latestMessage: z.string().max(crewFinishPreviewMaxChars).optional(),
        latestMessageTruncated: z.boolean().optional(),
        messageCount: z.number().int().nonnegative().optional(),
        taskShortId: taskShortIdSchema,
        title: taskTitleSchema,
    })
    .strict();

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
