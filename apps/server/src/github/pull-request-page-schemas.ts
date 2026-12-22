import * as z from 'zod';
import { pullRequestSchema } from './pull-request-read.ts';

const personSchema = z
    .object({ avatar_url: z.string().nullish(), id: z.number(), login: z.string().min(1) })
    .nullish()
    .transform((person) => person ?? null);
const htmlSchema = z.string().nullish();

export const pageRepositorySchema = z.object({
    allow_merge_commit: z.boolean().optional(),
    allow_rebase_merge: z.boolean().optional(),
    allow_squash_merge: z.boolean().optional(),
});

export const pagePullSchema = pullRequestSchema.extend({
    base: z.object({ ref: z.string().min(1) }),
    body_html: htmlSchema,
    commits: z.number().int().nonnegative(),
    created_at: z.string().min(1),
    head: z.object({ ref: z.string().min(1), sha: z.string().min(1) }),
    mergeable: z.boolean().nullish(),
    mergeable_state: z.string().nullish(),
    user: personSchema,
});

export const pageFilesSchema = z.array(
    z.object({
        additions: z.number().int().nonnegative(),
        deletions: z.number().int().nonnegative(),
        filename: z.string().min(1),
        patch: z.string().nullish(),
        previous_filename: z.string().min(1).nullish(),
        status: z.string(),
    })
);

export const pageCheckRunsSchema = z.object({
    check_runs: z.array(
        z.object({
            conclusion: z.string().nullable(),
            html_url: z.string().nullish(),
            id: z.number(),
            name: z.string().min(1),
            output: z.object({ title: z.string().nullish() }).nullish(),
            status: z.string(),
        })
    ),
});

export const pageStatusSchema = z.object({
    statuses: z.array(
        z.object({
            context: z.string().min(1),
            description: z.string().nullish(),
            id: z.number(),
            state: z.string(),
            target_url: z.string().nullish(),
        })
    ),
});

export const pageReviewsSchema = z.array(
    z.object({
        body_html: htmlSchema,
        html_url: z.url(),
        id: z.number(),
        state: z.string(),
        submitted_at: z.string().nullish(),
        user: personSchema,
    })
);

export const pageLineCommentsSchema = z.array(
    z.object({
        body_html: htmlSchema,
        created_at: z.string().min(1),
        html_url: z.url(),
        id: z.number(),
        in_reply_to_id: z.number().nullish(),
        line: z.number().int().positive().nullish(),
        original_line: z.number().int().positive().nullish(),
        path: z.string().min(1),
        user: personSchema,
    })
);

export const pageIssueCommentsSchema = z.array(
    z.object({
        body_html: htmlSchema,
        created_at: z.string().min(1),
        html_url: z.url(),
        id: z.number(),
        user: personSchema,
    })
);

export const pageThreadsSchema = z.object({
    data: z.object({
        repository: z.object({
            pullRequest: z.object({
                reviewDecision: z
                    .enum(['APPROVED', 'CHANGES_REQUESTED', 'REVIEW_REQUIRED'])
                    .nullable(),
                reviewThreads: z.object({
                    nodes: z.array(
                        z.object({
                            comments: z.object({
                                nodes: z.array(z.object({ databaseId: z.number().nullable() })),
                            }),
                            isResolved: z.boolean(),
                        })
                    ),
                }),
            }),
        }),
    }),
});

export type PageRepository = z.infer<typeof pageRepositorySchema>;
export type PagePull = z.infer<typeof pagePullSchema>;
export type PageFile = z.infer<typeof pageFilesSchema>[number];
export type PageCheckRun = z.infer<typeof pageCheckRunsSchema>['check_runs'][number];
export type PageStatus = z.infer<typeof pageStatusSchema>['statuses'][number];
export type PageReview = z.infer<typeof pageReviewsSchema>[number];
export type PageLineComment = z.infer<typeof pageLineCommentsSchema>[number];
export type PageIssueComment = z.infer<typeof pageIssueCommentsSchema>[number];
export type PageThreads = z.infer<typeof pageThreadsSchema>['data']['repository']['pullRequest'];
export type PagePerson = z.infer<typeof personSchema>;
