import type { PullRequestComment, PullRequestPage } from '@haus/api';

export function testPullRequestPage(overrides: Partial<PullRequestPage> = {}) {
    return {
        author: { avatarUrl: null, login: 'haus-agent' },
        baseRef: 'main',
        bodyHtml: '<p>Adds the settings page.</p>',
        checks: [],
        comments: [],
        commentsTruncated: false,
        commits: 2,
        createdAt: '2026-12-20T10:00:00.000Z',
        files: [],
        filesTruncated: false,
        headRef: 'settings-page',
        mergeability: { methods: ['squash'], state: 'ready' },
        missing: [],
        previewUrl: null,
        reading: {
            additions: 12,
            changedFiles: 2,
            checks: 'passing',
            deletions: 3,
            headSha: 'a1b2c3',
            number: 42,
            observedAt: '2026-12-20T10:00:00.000Z',
            repository: 'acme/api',
            review: 'none',
            settledAt: null,
            source: 'github',
            state: 'open',
            title: 'Settings page',
            url: 'https://github.com/acme/api/pull/42',
        },
        tasks: [
            {
                archived: false,
                chatId: 'cht_task',
                id: 'tsk_12',
                shortId: 'SEC-12',
                title: 'Build the settings page',
            },
        ],
        ...overrides,
    } satisfies PullRequestPage;
}

export function testPullRequestComment(overrides: Partial<PullRequestComment> = {}) {
    return {
        author: { avatarUrl: null, login: 'octo' },
        bodyHtml: '<p>Looks off on small screens.</p>',
        createdAt: '2026-12-20T11:00:00.000Z',
        id: 'comment-1',
        kind: 'comment',
        line: null,
        path: null,
        resolved: false,
        url: 'https://github.com/acme/api/pull/42#issuecomment-1',
        ...overrides,
    } satisfies PullRequestComment;
}
