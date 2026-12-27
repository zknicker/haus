import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { pullRequestReadingSchema } from './pull-request.ts';
import { taskLinkSchema, taskShortIdSchema } from './task-short-id.ts';

export function taskBriefNonce(taskId: string) {
    return `task-brief:${taskId}`;
}

export const TASK_TITLE_MAX_CHARS = 200;
export const TASK_DESCRIPTION_MAX_CHARS = 20_000;

export const taskTitleSchema = z.string().trim().min(1).max(TASK_TITLE_MAX_CHARS);
export const taskDescriptionSchema = z.string().max(TASK_DESCRIPTION_MAX_CHARS);

/** A person or an Agent of the Server: who started a Task, or who acts on one. */
export const taskActorSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('user'), userId: idSchema }).strict(),
    z.object({ kind: z.literal('agent'), agentId: idSchema }).strict(),
]);

export type TaskActor = z.infer<typeof taskActorSchema>;

/**
 * The Message a Task started from: in a Channel, which need not be the Task's
 * Project, or in a DM, shown only to readers of that DM. Null for a filed Task
 * and once the origin's Chat is deleted.
 */
export const taskOriginSchema = z.object({ chatId: idSchema, messageId: idSchema }).strict();

export type TaskOrigin = z.infer<typeof taskOriginSchema>;

/**
 * Capy's thread status, derived from the Task's session and never written by hand: a turn is
 * running or starting, a turn is due on an offline Machine, its last turn settled, or its last
 * turn failed.
 */
export const taskActivitySchema = z.enum(['working', 'waiting', 'idle', 'failed']);

export type TaskActivity = z.infer<typeof taskActivitySchema>;

/** Auto titles are a short summary of the first message; a custom title may run to the full cap. */
export const TASK_AUTO_TITLE_MAX_CHARS = 80;

const taskFields = {
    activity: taskActivitySchema,
    agentId: idSchema.nullable(),
    archivedAt: timestampSchema.nullable(),
    captainId: idSchema.nullable(),
    chatId: idSchema.nullable(),
    computerId: idSchema.nullable(),
    createdAt: timestampSchema,
    createdBy: taskActorSchema,
    description: taskDescriptionSchema,
    followed: z.boolean(),
    id: idSchema,
    lastActivityAt: timestampSchema.nullable(),
    model: z.string().min(1).max(128).nullable(),
    origin: taskOriginSchema.nullable(),
    parentTask: z
        .object({
            id: idSchema,
            shortId: taskShortIdSchema,
            title: taskTitleSchema,
            originSequence: z.number().int().nullable(),
        })
        .strict()
        .nullish(),
    projectId: idSchema,
    serverId: idSchema,
    shortId: taskShortIdSchema,
    title: taskTitleSchema,
    titleCustom: z.boolean(),
    updatedAt: timestampSchema,
    version: z.number().int().positive(),
};

/**
 * A Task as one reader sees it. `activity` is the Task's own; `followed` (the reader follows it,
 * which is My tasks) is the reader's.
 */
export const taskSchema = z.object(taskFields).strict();

export type Task = z.infer<typeof taskSchema>;

/**
 * Where a message that references a Task lives, named without a second read:
 * the Channel, DM, Captain chat, or Task Chat it sits in.
 */
export const taskMessagePlaceSchema = z
    .object({
        chatId: idSchema,
        chatKind: z.enum(['channel', 'dm', 'captain', 'task']),
        /**
         * The Channel's name, or for a Task Chat its Project's name. Null for a DM, which a
         * context label never names by its peer, and for a Captain chat, which has no name.
         */
        chatName: z.string().min(1).nullable(),
    })
    .strict()
    .refine(
        ({ chatKind, chatName }) =>
            (chatKind === 'channel' || chatKind === 'task') === (chatName !== null),
        {
            message: 'A Channel and a Task Chat have a name; a DM and a Captain chat have none.',
            path: ['chatName'],
        }
    );

export type TaskMessagePlace = z.infer<typeof taskMessagePlaceSchema>;

/** A message that references the Task: its **Mentioned in**, newest first. */
export const taskMentionSchema = z
    .object({
        authorLabel: z.string().min(1),
        chatId: idSchema,
        createdAt: timestampSchema,
        excerpt: z.string().max(500),
        messageId: idSchema,
        place: taskMessagePlaceSchema,
    })
    .strict();

/**
 * A Reminder on the Task: set on it (anchored in its own Chat)
 * or one whose description references it. Its **Reminders**.
 */
export const taskReminderRefSchema = z
    .object({
        anchorChatId: idSchema,
        kind: z.enum(['once', 'recurring']),
        /** Null once a one-shot fired or the Reminder was canceled. */
        nextFireAt: timestampSchema.nullable(),
        reminderId: idSchema,
        setBy: z.object({ agentId: idSchema, displayName: z.string().min(1) }).strict(),
        title: z.string().min(1),
    })
    .strict();

export const taskDetailSchema = z
    .object({
        ...taskFields,
        /**
         * The run the Task's agent is executing now, null between turns. Its
         * start and settle publish `task.onUpdated`, so a reread follows it.
         */
        activeRunId: idSchema.nullable(),
        /**
         * The description as clients render it, resolved when read: the bare
         * `@handle`, `#channel`, and `#channel:shortid` tokens an Agent's Message
         * has rewritten into references when written, rewritten the same way.
         * Never stored; `description` stays the source a reader edits.
         */
        descriptionContent: z.string(),
        /** The Task references in `descriptionContent`, like a Message's `taskLinks`. */
        descriptionTaskLinks: z.array(taskLinkSchema),
        mentions: z.array(taskMentionSchema),
        pullRequests: z.array(pullRequestReadingSchema),
        reminders: z.array(taskReminderRefSchema),
        /** The repo Haus checks out for the Task and the branch it starts from; null `ref` is the default branch. */
        repo: z.object({ name: z.string(), ref: z.string().nullable() }).strict().nullable(),
        unreadCount: z.number().int().nonnegative(),
    })
    .strict();

export type TaskMention = z.infer<typeof taskMentionSchema>;
export type TaskReminderRef = z.infer<typeof taskReminderRefSchema>;
export type TaskDetail = z.infer<typeof taskDetailSchema>;

const taskPullStatusSchema = pullRequestReadingSchema
    .pick({
        additions: true,
        checks: true,
        deletions: true,
        number: true,
        repository: true,
        review: true,
        state: true,
    })
    .extend({ deploymentFailed: z.boolean().optional() });
export const taskListSchema = z.array(
    taskSchema.extend({
        pullStatuses: z.array(taskPullStatusSchema).optional(),
    })
);
export type TaskListItem = z.infer<typeof taskListSchema>[number];

export const taskMutationResultSchema = z.object({ task: taskSchema }).strict();

export type TaskMutationResult = z.infer<typeof taskMutationResultSchema>;

/**
 * `task.onCreated` / `task.onUpdated`: a Task was created, edited, archived, or
 * unarchived. Every member. Ids only: the App invalidates that Task and the
 * Task lists.
 */
export const taskCreatedEventSchema = z
    .object({
        chatId: idSchema.nullable(),
        serverId: idSchema,
        taskId: idSchema,
        version: z.number().int().positive(),
    })
    .strict();

export const taskUpdatedEventSchema = taskCreatedEventSchema.extend({
    pullRequest: pullRequestReadingSchema.pick({ number: true, repository: true }).optional(),
});

/**
 * `task.onFollowUpdated`: the subscriber followed or unfollowed a Task. Reader
 * only. Names the Task's Chat so the App invalidates that Task and its unread.
 */
export const taskFollowUpdatedEventSchema = z
    .object({
        chatId: idSchema,
        followed: z.boolean(),
        serverId: idSchema,
        taskId: idSchema,
    })
    .strict();

export const taskTurnMessagesMax = 50;

/**
 * `task.onTurnSettled`: a Task's turn finished, for the person who started the Task, or failed for
 * good, for the person who was steering it. That person only. A failure Haus still retries
 * publishes nothing. Carries the facts `taskTurnNotificationReason` reads, with the turn's
 * messages newest first.
 */
export const taskTurnSettledEventSchema = z
    .object({
        chatId: idSchema,
        messageIds: z.array(idSchema).max(taskTurnMessagesMax),
        originMessageId: idSchema.nullable(),
        outcome: z.enum(['finished', 'failed']),
        runId: idSchema,
        sequence: z.number().int().nonnegative(),
        serverId: idSchema,
        starterUserId: idSchema.nullable(),
        /** Who was steering a failed turn; null on a finished one. */
        steererUserId: idSchema.nullable(),
        taskId: idSchema,
    })
    .strict();

export type TaskCreatedEvent = z.infer<typeof taskCreatedEventSchema>;
export type TaskTurnSettledEvent = z.infer<typeof taskTurnSettledEventSchema>;
export type TaskUpdatedEvent = z.infer<typeof taskUpdatedEventSchema>;
export type TaskFollowUpdatedEvent = z.infer<typeof taskFollowUpdatedEventSchema>;
