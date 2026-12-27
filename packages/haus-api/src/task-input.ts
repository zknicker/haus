import * as z from 'zod';
import { agentReasoningEffortSchema } from './agent-execution.ts';
import { idSchema } from './chat-contract-primitives.ts';
import { repoNameSchema } from './repos.ts';
import { taskShortIdSchema } from './task-short-id.ts';
import { taskDescriptionSchema, taskTitleSchema } from './task.ts';

const expectedVersionSchema = z.number().int().positive();

/** `task.list`: active Tasks by default, or archived ones; optionally one Project's. */
export const taskListInputSchema = z
    .object({
        archived: z.boolean().optional(),
        projectId: idSchema.optional(),
        serverId: idSchema,
    })
    .strict();

/** `task.listActive`: every active Task on the Server, for the sidebar. */
export const taskListActiveInputSchema = z.object({ serverId: idSchema }).strict();

/**
 * `task.archive` / `task.unarchive`: set or clear `archived_at`. Archiving
 * cancels the Task's pending reminders; unarchiving does not restore them.
 * Answers with `taskMutationResultSchema`.
 */
export const taskArchiveInputSchema = z
    .object({
        expectedVersion: expectedVersionSchema,
        serverId: idSchema,
        taskId: idSchema,
    })
    .strict();

export const taskCompleteInputSchema = taskArchiveInputSchema.extend({
    issue: z.object({ id: idSchema, version: expectedVersionSchema }).strict().nullable(),
});

/**
 * `task.retryCheckout`: try a Task's starting repo again after it did not open, or with
 * `withoutRepo` begin the Task with no repo. Answers with `taskMutationResultSchema`.
 */
export const taskRetryCheckoutInputSchema = z
    .object({ serverId: idSchema, taskId: idSchema, withoutRepo: z.boolean() })
    .strict();
export type TaskRetryCheckoutInput = z.infer<typeof taskRetryCheckoutInputSchema>;
export type TaskCompleteInput = z.infer<typeof taskCompleteInputSchema>;

/** `task.setFollow`: follow or unfollow a Task by hand. */
export const taskSetFollowInputSchema = z
    .object({
        followed: z.boolean(),
        serverId: idSchema,
        taskId: idSchema,
    })
    .strict();

export const taskFollowReceiptSchema = z
    .object({
        followed: z.boolean(),
        serverId: idSchema,
        taskId: idSchema,
    })
    .strict();

/** Address a Task by id, or by its short id (`k3mq7xta`). */
export const taskGetInputSchema = z.union([
    z.object({ serverId: idSchema, taskId: idSchema }).strict(),
    z.object({ serverId: idSchema, shortId: taskShortIdSchema }).strict(),
]);

export const taskUpdateInputSchema = z
    .object({
        expectedVersion: expectedVersionSchema,
        patch: z
            .object({
                description: taskDescriptionSchema.optional(),
                title: taskTitleSchema.optional(),
            })
            .strict()
            .refine((patch) => Object.keys(patch).length > 0, 'Provide at least one task field.'),
        serverId: idSchema,
        taskId: idSchema,
    })
    .strict();

/**
 * `task.create`: a person files a Task in a Project. It has no origin.
 * Answers with `taskMutationResultSchema`.
 */
export const taskCreateInputSchema = z
    .object({
        description: taskDescriptionSchema.optional(),
        projectId: idSchema,
        serverId: idSchema,
        title: taskTitleSchema,
    })
    .strict();

export const TASK_BRIEF_MAX_CHARS = 20_000;

export const taskBriefSchema = z.string().trim().min(1).max(TASK_BRIEF_MAX_CHARS);

/** The starter's idempotency key: a retried start with the same id returns the same Task. */
export const taskStartRequestIdSchema = z.string().trim().min(1).max(128);

/** A model the Server's model logins run, by id; the harness follows the model. */
export const taskModelSchema = z.string().trim().min(1).max(128);

const agentTaskStartTargetSchema = z.string().trim().min(1).max(200);

/** A git ref a Task starts from: a branch, tag or commit, never whitespace or a revision range. */
export const taskStartRefSchema = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\s~^:?*[\\]+$/u, 'Name a branch, tag or commit.');

/** The reasoning effort a person picks for a Task; it must be one the model supports. */
export const taskReasoningEffortSchema = agentReasoningEffortSchema.exclude(['default']);
export type TaskReasoningEffort = z.infer<typeof taskReasoningEffortSchema>;

/**
 * `task.start`: a person starts a Task in a Project. The prompt is its first message.
 * The Machine defaults to the Project's default Machine, and the title to a summary of the
 * prompt. With `captainId`, the Task works under that Captain: it reads the Captain's `WORKER.md`,
 * the Captain may message it, and hears when it ends. The person is still who started it. With
 * `origin`, that Channel message becomes its origin. `repo`, one of the Server's
 * repos, is checked out before the first turn, on `ref` or else its default branch.
 * `reasoningEffort` defaults to the model's own default. `attachmentIds` are the person's own
 * uploads to the Project's chat; they move to the Task with its first message, whose prompt may
 * then be empty. Answers with `taskMutationResultSchema`; the same `requestId` answers the same
 * Task.
 */
export const taskStartInputSchema = z
    .object({
        attachmentIds: z.array(idSchema).optional(),
        captainId: idSchema.optional(),
        computerId: idSchema.optional(),
        model: taskModelSchema,
        origin: z.object({ chatId: idSchema, messageId: idSchema }).strict().optional(),
        projectId: idSchema,
        prompt: z.string().trim().max(TASK_BRIEF_MAX_CHARS),
        reasoningEffort: taskReasoningEffortSchema.optional(),
        ref: taskStartRefSchema.optional(),
        repo: repoNameSchema.optional(),
        requestId: taskStartRequestIdSchema,
        serverId: idSchema,
        title: taskTitleSchema.optional(),
    })
    .strict()
    .refine((input) => input.prompt.length > 0 || (input.attachmentIds?.length ?? 0) > 0, {
        message: 'A Task needs a prompt or an attachment.',
        path: ['prompt'],
    })
    .refine((input) => new Set(input.attachmentIds).size === (input.attachmentIds?.length ?? 0), {
        message: 'Attachment ids must be unique.',
        path: ['attachmentIds'],
    })
    .refine((input) => input.ref === undefined || input.repo !== undefined, {
        message: 'Name the repo of the `ref` with `repo`.',
        path: ['repo'],
    });

const agentTaskStartBriefSchema = z
    .object({
        brief: taskBriefSchema.optional(),
        from: idSchema.optional(),
        issue: z.string().trim().min(1).max(64).optional(),
        machine: z.string().trim().min(1).max(200).optional(),
        model: taskModelSchema.optional(),
        ref: z.string().trim().min(1).max(200).optional(),
        repo: z
            .string()
            .trim()
            .regex(/^[\w.-]+\/[\w.-]+$/u, 'Name the repo as owner/name.')
            .nullable()
            .optional(),
        requestId: taskStartRequestIdSchema.optional(),
        sendDraft: z.literal(false).optional(),
        target: agentTaskStartTargetSchema.optional(),
        title: taskTitleSchema.optional(),
    })
    .strict()
    .refine((input) => input.issue !== undefined || input.brief !== undefined, {
        message: 'Give the Task an Issue or a brief.',
        path: ['brief'],
    })
    .refine((input) => input.from === undefined || input.target !== undefined, {
        message: 'Name the chat of the `from` message with `target`.',
        path: ['target'],
    })
    .refine((input) => input.ref === undefined || Boolean(input.repo), {
        message: 'Name the repo of the `ref` with `repo`.',
        path: ['repo'],
    });

const agentTaskStartDraftSchema = z
    .object({ sendDraft: z.literal(true), target: agentTaskStartTargetSchema })
    .strict();

export const agentTaskStartInputSchema = z.discriminatedUnion('sendDraft', [
    agentTaskStartDraftSchema,
    agentTaskStartBriefSchema,
]);

export type AgentTaskStartInput = z.infer<typeof agentTaskStartInputSchema>;
export type TaskStartInput = z.infer<typeof taskStartInputSchema>;
export type TaskCreateInput = z.infer<typeof taskCreateInputSchema>;
export type TaskListInput = z.infer<typeof taskListInputSchema>;
export type TaskGetInput = z.infer<typeof taskGetInputSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateInputSchema>;
export type TaskListActiveInput = z.infer<typeof taskListActiveInputSchema>;
export type TaskArchiveInput = z.infer<typeof taskArchiveInputSchema>;
export type TaskSetFollowInput = z.infer<typeof taskSetFollowInputSchema>;
export type TaskFollowReceipt = z.infer<typeof taskFollowReceiptSchema>;
