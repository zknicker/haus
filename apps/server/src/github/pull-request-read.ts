import type { PullRequestReading, PullRequestState } from '@haus/api';
import * as z from 'zod';
import {
    GithubApiError,
    type GithubApiTransport,
    githubNextPage,
    githubRequest,
} from './github-api.ts';

export interface GithubPullRequestFacts {
    additions: number;
    changedFiles: number;
    checks: PullRequestReading['checks'];
    deletions: number;
    headSha: string;
    mergeSha: string | null;
    review: PullRequestReading['review'];
    settledAt: Date | null;
    state: PullRequestState;
    title: string;
}

export const pullRequestSchema = z.object({
    additions: z.number().int().nonnegative(),
    changed_files: z.number().int().nonnegative(),
    closed_at: z.string().nullable(),
    deletions: z.number().int().nonnegative(),
    draft: z.boolean(),
    head: z.object({ sha: z.string().min(1) }),
    merge_commit_sha: z.string().min(1).nullish(),
    merged_at: z.string().nullable(),
    state: z.enum(['open', 'closed']),
    title: z.string().min(1),
});
const reviewsSchema = z.array(
    z.object({ state: z.string(), user: z.object({ id: z.number() }).nullable() })
);
const checkRunsSchema = z.object({
    check_runs: z.array(z.object({ conclusion: z.string().nullable(), status: z.string() })),
});
const commitStatusSchema = z.object({ statuses: z.array(z.object({ state: z.string() })) });

export const failingConclusions = new Set([
    'action_required',
    'cancelled',
    'failure',
    'startup_failure',
    'timed_out',
]);

export async function readGithubPullRequest(
    input: { number: number; repository: string; token: string },
    transport: GithubApiTransport
) {
    const credential = { kind: 'installation', token: input.token } as const;
    const get = async (path: string, query?: Record<string, number>) =>
        await githubRequest({ credential, path, query }, transport);
    const base = `/repos/${input.repository}`;
    const pull = readBody(pullRequestSchema, (await get(`${base}/pulls/${input.number}`)).body);
    const [reviews, checkRuns, status] = [
        await readReviews(credential, `${base}/pulls/${input.number}/reviews`, transport),
        readBody(
            checkRunsSchema,
            (await get(`${base}/commits/${pull.head.sha}/check-runs`, { per_page: 100 })).body
        ),
        readBody(commitStatusSchema, (await get(`${base}/commits/${pull.head.sha}/status`)).body),
    ];
    return {
        additions: pull.additions,
        changedFiles: pull.changed_files,
        checks: rollupChecks(checkRuns.check_runs, status.statuses),
        deletions: pull.deletions,
        headSha: pull.head.sha,
        mergeSha: pull.merged_at ? (pull.merge_commit_sha ?? null) : null,
        review: rollupReview(reviews),
        settledAt: settledAt(pull),
        state: pullRequestState(pull),
        title: pull.title,
    } satisfies GithubPullRequestFacts;
}

export function rollupChecks(
    checkRuns: readonly { conclusion: string | null; status: string }[],
    statuses: readonly { state: string }[]
) {
    const failed =
        checkRuns.some((run) => failingConclusions.has(run.conclusion ?? '')) ||
        statuses.some((status) => status.state === 'failure' || status.state === 'error');
    if (failed) {
        return 'failing' satisfies GithubPullRequestFacts['checks'];
    }
    if (
        checkRuns.some((run) => run.status !== 'completed') ||
        statuses.some((status) => status.state === 'pending')
    ) {
        return 'pending' satisfies GithubPullRequestFacts['checks'];
    }
    return (
        checkRuns.length + statuses.length > 0 ? 'passing' : 'none'
    ) satisfies GithubPullRequestFacts['checks'];
}

export function rollupReview(reviews: readonly { state: string; user: { id: number } | null }[]) {
    const latest = new Map<number, string>();
    for (const review of reviews) {
        if (review.user && review.state !== 'COMMENTED' && review.state !== 'PENDING') {
            latest.set(review.user.id, review.state);
        }
    }
    const verdicts = [...latest.values()];
    if (verdicts.includes('CHANGES_REQUESTED')) {
        return 'changes-requested' satisfies GithubPullRequestFacts['review'];
    }
    return (
        verdicts.includes('APPROVED') ? 'approved' : 'none'
    ) satisfies GithubPullRequestFacts['review'];
}

async function readReviews(
    credential: { kind: 'installation'; token: string },
    path: string,
    transport: GithubApiTransport
) {
    const reviews: z.infer<typeof reviewsSchema> = [];
    let next: string | null = path;
    while (next) {
        const page = await githubRequest(
            { credential, path: next, query: next === path ? { per_page: 100 } : undefined },
            transport
        );
        reviews.push(...readBody(reviewsSchema, page.body));
        next = githubNextPage(page.headers);
    }
    return reviews;
}

export function pullRequestState(pull: z.infer<typeof pullRequestSchema>) {
    if (pull.merged_at) {
        return 'merged' satisfies PullRequestState;
    }
    if (pull.state === 'closed') {
        return 'closed' satisfies PullRequestState;
    }
    return (pull.draft ? 'draft' : 'open') satisfies PullRequestState;
}

export function settledAt(pull: z.infer<typeof pullRequestSchema>) {
    const at = pull.merged_at ?? pull.closed_at;
    return (at ? new Date(at) : null) satisfies Date | null;
}

export function readBody<T>(schema: z.ZodType<T>, body: unknown) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
        throw new GithubApiError('refused', null, 'GitHub sent an unreadable pull request.');
    }
    return parsed.data;
}
