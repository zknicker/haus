import type { PullRequestMergeMethod, PullRequestPagePart } from '@haus/api';
import type * as z from 'zod';
import {
    GithubApiError,
    type GithubApiTransport,
    type GithubResponse,
    githubNextPage,
    githubRequest,
} from './github-api.ts';
import { type PullRequestSource, unlessHidden } from './pull-request-access.ts';
import {
    pageCheckRunsSchema,
    pageFilesSchema,
    pageIssueCommentsSchema,
    pageLineCommentsSchema,
    pagePullSchema,
    pageRepositorySchema,
    pageReviewsSchema,
    pageRulesSchema,
    pageStatusSchema,
} from './pull-request-page-schemas.ts';
import { readBody } from './pull-request-read.ts';

const renderedHtml = 'application/vnd.github.full+json';
const filePages = 3;
const commentPages = 2;
const everyMethod: PullRequestMergeMethod[] = ['merge', 'squash', 'rebase'];

export async function readGithubPullRequestPage(
    source: PullRequestSource,
    transport: GithubApiTransport
) {
    const { list, newest, one } = pageReader(source, transport);
    const repositoryPath = `/repos/${source.repository}`;
    const pullPath = `${repositoryPath}/pulls/${source.number}`;
    const pull = await unlessHidden(one(pagePullSchema, pullPath));
    if (!pull) {
        const repository = await unlessHidden(one(pageRepositorySchema, repositoryPath));
        return { kind: 'unavailable', reason: repository ? 'not-found' : 'no-access' } as const;
    }
    const commitPath = `${repositoryPath}/commits/${pull.head.sha}`;
    const [checkRuns, statuses, files, issueComments, lineComments, reviews, rules] =
        await Promise.all([
            unlessFailed(one(pageCheckRunsSchema, `${commitPath}/check-runs`, { per_page: 100 })),
            unlessFailed(one(pageStatusSchema, `${commitPath}/status`, { per_page: 100 })),
            unlessFailed(list(pageFilesSchema, `${pullPath}/files`, filePages)),
            unlessFailed(
                newest(
                    pageIssueCommentsSchema,
                    `${repositoryPath}/issues/${source.number}/comments`,
                    commentPages
                )
            ),
            unlessFailed(newest(pageLineCommentsSchema, `${pullPath}/comments`, commentPages)),
            unlessFailed(newest(pageReviewsSchema, `${pullPath}/reviews`, commentPages)),
            unlessFailed(readRules(source, transport)),
        ]);
    const comments = [issueComments, lineComments, reviews];
    const parts: [PullRequestPagePart, readonly unknown[]][] = [
        ['checks', [checkRuns, statuses]],
        ['comments', comments],
        ['files', [files]],
    ];
    return {
        checkRuns: checkRuns?.check_runs ?? [],
        commentsTruncated: comments.some((read) => read?.truncated),
        files: files ?? [],
        issueComments: issueComments?.items ?? [],
        kind: 'read',
        lineComments: lineComments?.items ?? [],
        mergeMethods: rules ? mergeMethods(rules) : everyMethod,
        missing: parts.filter(([, reads]) => reads.includes(null)).map(([part]) => part),
        pull,
        reviewDecision: rules?.pullRequest.reviewDecision ?? null,
        reviewThreads: rules?.pullRequest.reviewThreads.nodes ?? [],
        reviews: reviews?.items ?? [],
        statuses: statuses?.statuses ?? [],
    } as const;
}

export type GithubPullRequestPage = Extract<
    Awaited<ReturnType<typeof readGithubPullRequestPage>>,
    { kind: 'read' }
>;

async function unlessFailed<T>(read: Promise<T>) {
    try {
        return await read;
    } catch (cause) {
        if (!(cause instanceof GithubApiError)) {
            throw cause;
        }
        console.warn('[haus] Part of a pull request page is missing.', cause.message);
        return null;
    }
}

function pageReader(source: PullRequestSource, transport: GithubApiTransport) {
    const credential = { kind: 'installation', token: source.token } as const;
    const read = (path: string, query?: Record<string, number>) =>
        githubRequest({ accept: renderedHtml, credential, path, query }, transport);
    return {
        list: async <T>(schema: z.ZodType<T[]>, path: string, maxPages: number) => {
            const items: T[] = [];
            let next: string | null = path;
            for (let page = 0; next && page < maxPages; page += 1) {
                const response = await read(next, next === path ? { per_page: 100 } : undefined);
                items.push(...readBody(schema, response.body));
                next = githubNextPage(response.headers);
            }
            return items;
        },
        newest: async <T>(schema: z.ZodType<T[]>, path: string, maxPages: number) => {
            const first = await read(path, { per_page: 100 });
            const last = lastPage(first);
            const from = Math.max(2, last - maxPages + 1);
            const rest = await Promise.all(
                Array.from({ length: Math.max(0, last - from + 1) }, (_, index) =>
                    read(path, { page: from + index, per_page: 100 })
                )
            );
            const truncated = last > maxPages;
            const kept = truncated ? rest : [first, ...rest];
            return { items: kept.flatMap(({ body }) => readBody(schema, body)), truncated };
        },
        one: async <T>(schema: z.ZodType<T>, path: string, query?: Record<string, number>) =>
            readBody(schema, (await read(path, query)).body),
    };
}

function lastPage({ headers }: GithubResponse) {
    const link = headers.get('link')?.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/u);
    return Number(link?.[1] ?? 1);
}

const rulesQuery = `query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
        mergeCommitAllowed
        rebaseMergeAllowed
        squashMergeAllowed
        pullRequest(number: $number) {
            reviewDecision
            reviewThreads(last: 100) {
                nodes { isResolved comments(first: 1) { nodes { databaseId } } }
            }
        }
    }
}`;

async function readRules(source: PullRequestSource, transport: GithubApiTransport) {
    const [owner, name] = source.repository.split('/');
    const { body } = await githubRequest(
        {
            body: { query: rulesQuery, variables: { name, number: source.number, owner } },
            credential: { kind: 'installation', token: source.token },
            method: 'POST',
            path: '/graphql',
        },
        transport
    );
    return readBody(pageRulesSchema, body).data.repository;
}

function mergeMethods(rules: z.infer<typeof pageRulesSchema>['data']['repository']) {
    const allowed = {
        merge: rules.mergeCommitAllowed,
        rebase: rules.rebaseMergeAllowed,
        squash: rules.squashMergeAllowed,
    };
    return everyMethod.filter((method) => allowed[method]);
}
