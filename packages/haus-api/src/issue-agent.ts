import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { issueCommentBodySchema, issueEventKinds } from './issue-timeline.ts';
import {
    issueCodeSchema,
    issueDescriptionSchema,
    issueDueOnSchema,
    issuePrioritySchema,
    issueStateSchema,
    issueTitleSchema,
} from './issue.ts';
import { pullRequestStates } from './pull-request.ts';
import { taskKeyPrefixSchema } from './task-key-ledger.ts';

export const agentIssueRefusalCodes = [
    'ISSUE_TAKEN',
    'ISSUE_ASSIGNEE_ARCHIVED',
    'ISSUE_PARENT_PROJECT',
    'ISSUE_PARENT_CYCLE',
    'ISSUE_PROJECT_NOT_HOME',
    'ISSUE_ASSIGNEE_REQUIRED',
    'ISSUE_ASSIGNEE_NOT_IN_PROJECT',
] as const;

export type AgentIssueRefusalCode = (typeof agentIssueRefusalCodes)[number];

export const ISSUE_ASSIGNEE_REF_PATTERN = /^(me|@\S+|task:\S+)$/u;

const assigneeRefSchema = z.string().trim().regex(ISSUE_ASSIGNEE_REF_PATTERN, {
    message: 'An assignee is me, an @handle, or task:<id>.',
});
const labelNamesSchema = z.array(z.string().trim().min(1).max(80)).max(20);
const expectedVersionSchema = z.number().int().positive();

const commaListSchema = z
    .union([z.string(), z.array(z.string())])
    .transform((value) =>
        (Array.isArray(value) ? value : [value]).flatMap((part) => part.split(','))
    );

export const agentIssueListQuerySchema = z.object({
    assignee: z.union([assigneeRefSchema, z.literal('none')]).optional(),
    parent: issueCodeSchema.optional(),
    project: taskKeyPrefixSchema.optional(),
    query: z.string().trim().min(1).max(200).optional(),
    state: commaListSchema.pipe(z.array(issueStateSchema).min(1)).optional(),
});

export const agentIssueShowQuerySchema = z.object({ code: issueCodeSchema });

const agentIssueFields = {
    assignee: assigneeRefSchema.nullable().optional(),
    description: issueDescriptionSchema.optional(),
    dueOn: issueDueOnSchema.nullable().optional(),
    labels: labelNamesSchema.optional(),
    parent: issueCodeSchema.nullable().optional(),
    priority: issuePrioritySchema.optional(),
    state: issueStateSchema.optional(),
};

/**
 * `project` files on another Project's board, which needs an assignee homed there. `target` and
 * `from` name the chat and message that asked for it, which every update to its filer repeats.
 */
export const agentIssueCreateInputSchema = z
    .object({
        ...agentIssueFields,
        from: idSchema.optional(),
        project: taskKeyPrefixSchema.optional(),
        target: z.string().trim().min(1).max(200).optional(),
        title: issueTitleSchema,
    })
    .strict()
    .refine((input) => (input.from === undefined) === (input.target === undefined), {
        message: 'Name the message with `from` and its chat with `target`.',
        path: ['target'],
    });

export const agentIssueUpdateInputSchema = z
    .object({
        ...agentIssueFields,
        code: issueCodeSchema,
        expectAssignee: assigneeRefSchema.nullable().optional(),
        expectedVersion: expectedVersionSchema.optional(),
        title: issueTitleSchema.optional(),
    })
    .strict()
    .refine(
        ({ assignee, description, dueOn, labels, parent, priority, state, title }) =>
            [assignee, description, dueOn, labels, parent, priority, state, title].some(
                (field) => field !== undefined
            ),
        'Provide at least one Issue field.'
    );

export const agentIssueWaitInputSchema = z
    .object({
        code: issueCodeSchema,
        decisionId: idSchema.nullable().optional(),
        dependency: issueCodeSchema.nullable().optional(),
        nextCheckAt: timestampSchema,
        reason: z.string().trim().min(1).max(500),
    })
    .strict();

export const agentIssueCommentInputSchema = z
    .object({ body: issueCommentBodySchema, code: issueCodeSchema, replyTo: idSchema.optional() })
    .strict();

export const agentIssueLinkInputSchema = z
    .object({ code: issueCodeSchema, taskId: idSchema })
    .strict();

export const agentIssueSubscriptionInputSchema = z
    .object({ code: issueCodeSchema, subscribed: z.boolean() })
    .strict();

export const agentIssueSubscriptionResponseSchema = z.object({
    code: issueCodeSchema,
    subscribed: z.boolean(),
});

export const agentIssueActorSchema = z.discriminatedUnion('kind', [
    z.object({ handle: z.string().nullable(), kind: z.literal('user') }),
    z.object({ handle: z.string().nullable(), kind: z.literal('captain') }),
    z.object({ kind: z.literal('task'), taskId: idSchema, title: z.string() }),
]);

export const agentIssueRowSchema = z.object({
    assignee: agentIssueActorSchema.nullable(),
    closedSubIssueCount: z.number().int().nonnegative(),
    code: issueCodeSchema,
    createdAt: timestampSchema,
    creator: agentIssueActorSchema,
    dueOn: z.string().nullable(),
    labels: z.array(z.string()),
    parent: issueCodeSchema.nullable(),
    priority: issuePrioritySchema,
    state: issueStateSchema,
    subIssueCount: z.number().int().nonnegative(),
    taskIds: z.array(idSchema),
    title: z.string(),
    updatedAt: timestampSchema,
    version: z.number().int().positive(),
});

export const agentIssueCommentRowSchema = z.object({
    author: agentIssueActorSchema,
    body: z.string(),
    createdAt: timestampSchema,
    id: idSchema,
    parentCommentId: idSchema.nullable(),
    replyToCommentId: idSchema.nullable(),
});

export const agentIssueActivityRowSchema = z.object({
    actor: agentIssueActorSchema.nullable(),
    createdAt: timestampSchema,
    from: z.string().nullable(),
    kind: z.enum(issueEventKinds),
    to: z.string().nullable(),
});

export const agentIssueListResponseSchema = z.object({
    issues: z.array(agentIssueRowSchema),
    omitted: z.number().int().nonnegative(),
});

export const agentIssueSingleResponseSchema = z.object({ issue: agentIssueRowSchema });

export const agentIssueShowResponseSchema = z.object({
    activity: z.array(agentIssueActivityRowSchema),
    comments: z.array(agentIssueCommentRowSchema),
    description: z.string(),
    issue: agentIssueRowSchema,
    pullRequests: z.array(
        z.object({
            number: z.number().int().positive(),
            repository: z.string(),
            state: z.enum(pullRequestStates).nullable(),
        })
    ),
    subIssues: z.array(agentIssueRowSchema),
});

export const agentIssueCommentReceiptQuerySchema = z.object({ receipt: z.literal('mentions') });

export const agentIssueCommentResponseSchema = z
    .object({
        comment: agentIssueCommentRowSchema,
        queuedCaptainMentions: z.array(z.string().min(1)).optional(),
    })
    .strict();

export type AgentIssueListQuery = z.infer<typeof agentIssueListQuerySchema>;
export type AgentIssueCreateInput = z.infer<typeof agentIssueCreateInputSchema>;
export type AgentIssueUpdateInput = z.infer<typeof agentIssueUpdateInputSchema>;
export type AgentIssueWaitInput = z.infer<typeof agentIssueWaitInputSchema>;
export type AgentIssueCommentInput = z.infer<typeof agentIssueCommentInputSchema>;
export type AgentIssueLinkInput = z.infer<typeof agentIssueLinkInputSchema>;
export type AgentIssueSubscriptionInput = z.infer<typeof agentIssueSubscriptionInputSchema>;
export type AgentIssueActor = z.infer<typeof agentIssueActorSchema>;
export type AgentIssueRow = z.infer<typeof agentIssueRowSchema>;
export type AgentIssueCommentRow = z.infer<typeof agentIssueCommentRowSchema>;
export type AgentIssueActivityRow = z.infer<typeof agentIssueActivityRowSchema>;
export type AgentIssueShowResponse = z.infer<typeof agentIssueShowResponseSchema>;
