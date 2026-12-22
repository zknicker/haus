import type * as z from 'zod';
import {
    GithubApiError,
    type GithubApiTransport,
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
    pageStatusSchema,
    type PageThreads,
    pageThreadsSchema,
} from './pull-request-page-schemas.ts';
import { readBody } from './pull-request-read.ts';

const renderedHtml = 'application/vnd.github.full+json';
const filePages = 3;

export async function readGithubPullRequestPage(
    source: PullRequestSource,
    transport: GithubApiTransport
) {
    const { list, one } = pageReader(source, transport);
    const repositoryPath = `/repos/${source.repository}`;
    const pullPath = `${repositoryPath}/pulls/${source.number}`;
    const repository = await unlessHidden(one(pageRepositorySchema, repositoryPath));
    if (!repository) {
        return { kind: 'unavailable', reason: 'no-access' } as const;
    }
    const pull = await unlessHidden(one(pagePullSchema, pullPath));
    if (!pull) {
        return { kind: 'unavailable', reason: 'not-found' } as const;
    }
    const commitPath = `${repositoryPath}/commits/${pull.head.sha}`;
    const [checkRuns, files, issueComments, lineComments, reviews, status, threads] =
        await Promise.all([
            one(pageCheckRunsSchema, `${commitPath}/check-runs`, { per_page: 100 }),
            list(pageFilesSchema, `${pullPath}/files`, filePages),
            list(pageIssueCommentsSchema, `${repositoryPath}/issues/${source.number}/comments`),
            list(pageLineCommentsSchema, `${pullPath}/comments`),
            list(pageReviewsSchema, `${pullPath}/reviews`),
            one(pageStatusSchema, `${commitPath}/status`, { per_page: 100 }),
            readThreads(source, transport),
        ]);
    return {
        checkRuns: checkRuns.check_runs,
        files,
        issueComments,
        kind: 'read',
        lineComments,
        pull,
        repository,
        reviews,
        statuses: status.statuses,
        threads,
    } as const;
}

export type GithubPullRequestPage = Extract<
    Awaited<ReturnType<typeof readGithubPullRequestPage>>,
    { kind: 'read' }
>;

function pageReader(source: PullRequestSource, transport: GithubApiTransport) {
    const credential = { kind: 'installation', token: source.token } as const;
    const read = (path: string, query?: Record<string, number>) =>
        githubRequest({ accept: renderedHtml, credential, path, query }, transport);
    return {
        list: async <T>(
            schema: z.ZodType<T[]>,
            path: string,
            maxPages = Number.POSITIVE_INFINITY
        ) => {
            const items: T[] = [];
            let next: string | null = path;
            for (let page = 0; next && page < maxPages; page += 1) {
                const response = await read(next, next === path ? { per_page: 100 } : undefined);
                items.push(...readBody(schema, response.body));
                next = githubNextPage(response.headers);
            }
            return items;
        },
        one: async <T>(schema: z.ZodType<T>, path: string, query?: Record<string, number>) =>
            readBody(schema, (await read(path, query)).body),
    };
}

const threadsQuery = `query($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
        pullRequest(number: $number) {
            reviewDecision
            reviewThreads(first: 100) {
                nodes { isResolved comments(first: 1) { nodes { databaseId } } }
            }
        }
    }
}`;

async function readThreads(source: PullRequestSource, transport: GithubApiTransport) {
    const [owner, name] = source.repository.split('/');
    try {
        const { body } = await githubRequest(
            {
                body: {
                    query: threadsQuery,
                    variables: { name, number: source.number, owner },
                },
                credential: { kind: 'installation', token: source.token },
                method: 'POST',
                path: '/graphql',
            },
            transport
        );
        return readBody(pageThreadsSchema, body).data.repository.pullRequest;
    } catch (cause) {
        if (!(cause instanceof GithubApiError) || cause.failure === 'retryable') {
            throw cause;
        }
        console.warn('[haus] GitHub did not answer for review threads', cause.message);
        return { reviewDecision: null, reviewThreads: { nodes: [] } } satisfies PageThreads;
    }
}
