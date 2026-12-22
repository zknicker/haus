import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { pullRequestReadingSchema } from './pull-request.ts';
import { repoNameSchema } from './repos.ts';
import { taskShortIdSchema } from './task-short-id.ts';
import { taskTitleSchema } from './task.ts';

export const pullRequestKeyInputSchema = z
    .object({
        number: z.number().int().positive(),
        repository: repoNameSchema,
        serverId: idSchema,
    })
    .strict();

export const pullRequestPersonSchema = z
    .object({ avatarUrl: z.url().nullable(), login: z.string().min(1) })
    .strict();

export const pullRequestFileSchema = z
    .object({
        additions: z.number().int().nonnegative(),
        deletions: z.number().int().nonnegative(),
        patch: z.string().nullable(),
        path: z.string().min(1),
        previousPath: z.string().min(1).nullable(),
        status: z.enum(['added', 'changed', 'removed', 'renamed']),
    })
    .strict();

export const pullRequestCheckSchema = z
    .object({
        id: z.string().min(1),
        name: z.string().min(1),
        state: z.enum(['failing', 'passing', 'pending', 'skipped']),
        summary: z.string().nullable(),
        url: z.url().nullable(),
    })
    .strict();

export const pullRequestCommentSchema = z
    .object({
        author: pullRequestPersonSchema.nullable(),
        bodyHtml: z.string(),
        createdAt: timestampSchema,
        id: z.string().min(1),
        kind: z.enum(['approved', 'changes-requested', 'comment', 'line']),
        line: z.number().int().positive().nullable(),
        path: z.string().min(1).nullable(),
        resolved: z.boolean(),
        url: z.url(),
    })
    .strict();

export const pullRequestMergeMethodSchema = z.enum(['merge', 'rebase', 'squash']);

export const pullRequestMergeabilitySchema = z.discriminatedUnion('state', [
    z
        .object({
            methods: z.array(pullRequestMergeMethodSchema).min(1),
            state: z.literal('ready'),
        })
        .strict(),
    z.object({ reason: z.string().min(1), state: z.literal('blocked') }).strict(),
    z.object({ state: z.literal('conflicts') }).strict(),
    z.object({ state: z.literal('checking') }).strict(),
    z.object({ state: z.literal('settled') }).strict(),
]);

export const pullRequestPagePartSchema = z.enum(['checks', 'comments', 'files']);

export const pullRequestPageSchema = z
    .object({
        author: pullRequestPersonSchema.nullable(),
        baseRef: z.string().min(1),
        bodyHtml: z.string(),
        checks: z.array(pullRequestCheckSchema),
        comments: z.array(pullRequestCommentSchema),
        commentsTruncated: z.boolean(),
        commits: z.number().int().nonnegative(),
        createdAt: timestampSchema,
        files: z.array(pullRequestFileSchema),
        filesTruncated: z.boolean(),
        headRef: z.string().min(1),
        mergeability: pullRequestMergeabilitySchema,
        missing: z.array(pullRequestPagePartSchema),
        previewUrl: z.url().nullable(),
        reading: pullRequestReadingSchema,
        tasks: z.array(
            z
                .object({
                    archived: z.boolean(),
                    chatId: idSchema.nullable(),
                    id: idSchema,
                    shortId: taskShortIdSchema,
                    title: taskTitleSchema,
                })
                .strict()
        ),
    })
    .strict();

export const pullRequestPageResultSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('page'), page: pullRequestPageSchema }).strict(),
    z
        .object({
            kind: z.literal('unavailable'),
            reason: z.enum(['no-access', 'not-found']),
        })
        .strict(),
]);

export const pullRequestMergeInputSchema = pullRequestKeyInputSchema
    .extend({ headSha: z.string().min(1).max(100), method: pullRequestMergeMethodSchema })
    .strict();

export const pullRequestMergeResultSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('merged') }).strict(),
    z.object({ kind: z.literal('head-moved') }).strict(),
    z.object({ kind: z.literal('refused'), reason: z.string().min(1) }).strict(),
]);

export type PullRequestKeyInput = z.infer<typeof pullRequestKeyInputSchema>;
export type PullRequestMergeInput = z.infer<typeof pullRequestMergeInputSchema>;
export type PullRequestPerson = z.infer<typeof pullRequestPersonSchema>;
export type PullRequestPage = z.infer<typeof pullRequestPageSchema>;
export type PullRequestPagePart = z.infer<typeof pullRequestPagePartSchema>;
export type PullRequestPageResult = z.infer<typeof pullRequestPageResultSchema>;
export type PullRequestCheck = z.infer<typeof pullRequestCheckSchema>;
export type PullRequestComment = z.infer<typeof pullRequestCommentSchema>;
export type PullRequestFile = z.infer<typeof pullRequestFileSchema>;
export type PullRequestMergeability = z.infer<typeof pullRequestMergeabilitySchema>;
export type PullRequestMergeMethod = z.infer<typeof pullRequestMergeMethodSchema>;
export type PullRequestMergeResult = z.infer<typeof pullRequestMergeResultSchema>;
