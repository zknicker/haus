export const pageHeadSha = 'ec26c3e57ca3a959ca5aad62de7213c562f8c821';
export const signedImage =
    'https://private-user-images.githubusercontent.com/1/before.png?jwt=signed';

export interface GithubPagePull {
    accepts: string[];
    draft: boolean;
    headSha: string;
    hidden: 'pull' | 'repository' | null;
    mergeable: boolean | null;
    mergeableState: string;
    mergedWith: string | null;
    methods: Record<string, boolean>;
    refusal: { message: string; status: number } | null;
}

export function openGithubPull() {
    return {
        accepts: [],
        draft: false,
        headSha: pageHeadSha,
        hidden: null,
        mergeable: true,
        mergeableState: 'unstable',
        mergedWith: null,
        methods: { allow_merge_commit: false, allow_rebase_merge: true, allow_squash_merge: true },
        refusal: null,
    } satisfies GithubPagePull as GithubPagePull;
}

export async function answerPullRequestPage(pull: GithubPagePull, request: Request) {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith('/access_tokens')) {
        return Response.json({
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
            token: 'ghs_page',
        });
    }
    if (pathname === '/graphql') {
        return Response.json(reviewThreads);
    }
    if (request.method === 'PUT') {
        return answerMerge(pull, (await request.json()) as { merge_method: string; sha: string });
    }
    pull.accepts.push(request.headers.get('accept') ?? '');
    const answers: Record<string, unknown> = {
        [`/repos/acme/api/commits/${pull.headSha}/check-runs`]: { check_runs: checkRuns },
        [`/repos/acme/api/commits/${pull.headSha}/status`]: { statuses },
        '/repos/acme/api/issues/1423/comments': issueComments,
        '/repos/acme/api/pulls/1423/comments': lineComments,
        '/repos/acme/api/pulls/1423/files': files,
        '/repos/acme/api/pulls/1423/reviews': reviews,
        ...(pull.hidden === 'pull' ? {} : { '/repos/acme/api/pulls/1423': pullJson(pull) }),
        ...(pull.hidden === 'repository' ? {} : { '/repos/acme/api': pull.methods }),
    };
    const answer = answers[pathname];
    return answer ? Response.json(answer) : notFound();
}

function answerMerge(pull: GithubPagePull, body: { merge_method: string; sha: string }) {
    if (pull.refusal) {
        return Response.json({ message: pull.refusal.message }, { status: pull.refusal.status });
    }
    if (body.sha !== pull.headSha) {
        return Response.json(
            { message: 'Head branch was modified. Review and try the merge again.' },
            { status: 409 }
        );
    }
    pull.mergedWith = body.merge_method;
    return Response.json({ merged: true, message: 'Merged', sha: 'a'.repeat(40) });
}

function pullJson(pull: GithubPagePull) {
    const mergedAt = pull.mergedWith ? '2026-11-02T09:00:00Z' : null;
    return {
        additions: 10,
        base: { ref: 'main' },
        body_html: `<p>Before and after</p><img src="${signedImage}">`,
        changed_files: 3,
        closed_at: mergedAt,
        commits: 2,
        created_at: '2026-11-01T08:00:00Z',
        deletions: 1,
        draft: pull.draft,
        head: { ref: 'fix-login', sha: pull.headSha },
        merge_commit_sha: 'a'.repeat(40),
        mergeable: pull.mergeable,
        mergeable_state: pull.mergeableState,
        merged_at: mergedAt,
        state: mergedAt ? 'closed' : 'open',
        title: 'Fix flaky login test',
        user: person('sage', 7),
    };
}

const checkRuns = [
    checkRun(1, 'build', 'success'),
    checkRun(2, 'e2e', 'failure', '2 tests failed'),
    checkRun(3, 'docs', 'skipped'),
];

const statuses = [
    {
        context: 'deploy',
        description: 'Building',
        id: 9,
        state: 'pending',
        target_url: 'https://deploy.example.com/9',
    },
];

const files = [
    {
        additions: 9,
        deletions: 1,
        filename: 'src/login.ts',
        patch: '@@ -1 +1 @@\n-old\n+new',
        status: 'modified',
    },
    {
        additions: 1,
        deletions: 0,
        filename: 'after.png',
        previous_filename: 'before.png',
        status: 'renamed',
    },
];

const reviews = [
    {
        body_html: '<p>Rename this</p>',
        html_url: 'https://github.com/acme/api/pull/1423#pullrequestreview-20',
        id: 20,
        state: 'CHANGES_REQUESTED',
        submitted_at: '2026-11-01T10:00:00Z',
        user: person('ada', 8),
    },
    {
        body_html: '',
        html_url: 'https://github.com/acme/api/pull/1423#pullrequestreview-21',
        id: 21,
        state: 'COMMENTED',
        submitted_at: '2026-11-01T10:30:00Z',
        user: person('ada', 8),
    },
];

const lineComments = [
    lineComment(30, null, '2026-11-01T11:00:00Z', 12),
    lineComment(31, 30, '2026-11-01T11:05:00Z', null),
    lineComment(32, null, '2026-11-01T09:00:00Z', 4),
];

const issueComments = [
    {
        body_html: '<p>Preview is up</p>',
        created_at: '2026-11-01T12:00:00Z',
        html_url: 'https://github.com/acme/api/pull/1423#issuecomment-40',
        id: 40,
        user: null,
    },
];

const reviewThreads = {
    data: {
        repository: {
            pullRequest: {
                reviewDecision: 'CHANGES_REQUESTED',
                reviewThreads: {
                    nodes: [
                        { comments: { nodes: [{ databaseId: 30 }] }, isResolved: true },
                        { comments: { nodes: [{ databaseId: 32 }] }, isResolved: false },
                    ],
                },
            },
        },
    },
};

function checkRun(id: number, name: string, conclusion: string, title: string | null = null) {
    return {
        conclusion,
        html_url: `https://github.com/acme/api/runs/${id}`,
        id,
        name,
        output: { title },
        status: 'completed',
    };
}

function lineComment(id: number, replyTo: number | null, createdAt: string, line: number | null) {
    return {
        body_html: '<p>Why?</p>',
        created_at: createdAt,
        html_url: `https://github.com/acme/api/pull/1423#discussion_r${id}`,
        id,
        in_reply_to_id: replyTo,
        line,
        original_line: 12,
        path: 'src/login.ts',
        user: person('ada', 8),
    };
}

function person(login: string, id: number) {
    return { avatar_url: `https://avatars.githubusercontent.com/u/${id}`, id, login };
}

function notFound() {
    return Response.json({ message: 'Not Found' }, { status: 404 });
}
