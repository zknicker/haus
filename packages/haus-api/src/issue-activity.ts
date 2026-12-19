import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { issueCodeSchema, issueStateSchema, issueTitleSchema } from './issue.ts';
import { taskShortIdSchema } from './task-short-id.ts';
import { taskTitleSchema } from './task.ts';

export const issueActivityInputSchema = z.object({ serverId: idSchema }).strict();

const task = z
    .object({
        brief: z.string().nullable(),
        shortId: taskShortIdSchema,
        title: taskTitleSchema,
    })
    .strict();

const activity = z.object({
    agentId: idSchema,
    byCrew: z.boolean(),
    code: issueCodeSchema,
    createdAt: timestampSchema,
    id: idSchema,
    title: issueTitleSchema,
});

export const issueActivitySchema = z.discriminatedUnion('kind', [
    activity.extend({ kind: z.literal('pickup') }),
    activity.extend({ kind: z.literal('resume') }),
    activity.extend({ kind: z.literal('start'), task }),
    activity.extend({ kind: z.literal('link'), task }),
    activity.extend({ kind: z.literal('move'), to: issueStateSchema }),
    activity.extend({ kind: z.literal('wait'), nextCheckAt: timestampSchema, reason: z.string() }),
]);
export type IssueActivity = z.infer<typeof issueActivitySchema>;
