import { expect, test } from 'bun:test';
import type { PullRequestPageResult } from '@haus/api';
import { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import type * as React from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { PullRequestBandControls, PullRequestPage } from './pull-request-page.tsx';
import { testPullRequestComment, testPullRequestPage } from './pull-request.fixture.ts';

const server = { id: 'srv_1', slug: 'acme' };
const source = { number: 42, repository: 'acme/api' };
const failing = {
    id: 'run-1',
    name: 'e2e',
    state: 'failing',
    summary: '2 tests failed',
    url: 'https://github.com/acme/api/runs/1',
} as const;

test('a ready pull request offers the merge and shows what changed', () => {
    const markup = render({
        kind: 'page',
        page: testPullRequestPage({
            files: [
                {
                    additions: 12,
                    deletions: 3,
                    patch: '@@ -1 +1 @@\n-secret old line\n+new line',
                    path: 'src/settings.tsx',
                    previousPath: null,
                    status: 'changed',
                },
            ],
            previewUrl: 'https://preview.example.com',
        }),
    });

    expect(markup).toContain('Settings page');
    expect(markup).toContain('Adds the settings page.');
    expect(markup).toContain('Ready to merge');
    expect(markup).toMatch(/>Merge<\/button>/);
    expect(markup).toContain('Open preview');
    expect(markup).toContain('src/settings.tsx');
    expect(markup).not.toContain('secret old line');
    expect(markup).not.toContain('Send to Task');
});

test('a failing check, conflicts and a comment can each go to the Task', () => {
    const markup = render({
        kind: 'page',
        page: testPullRequestPage({
            checks: [failing],
            comments: [testPullRequestComment()],
            mergeability: { state: 'conflicts' },
        }),
    });

    expect(markup).toContain('It has conflicts with main.');
    expect(markup).toContain('2 tests failed');
    expect(markup.match(/>Send to Task</g)).toHaveLength(3);
    expect(markup).not.toMatch(/>Merge<\/button>/);
});

test('without a Task there is nowhere to send', () => {
    const markup = render({
        kind: 'page',
        page: testPullRequestPage({
            checks: [failing],
            comments: [testPullRequestComment()],
            mergeability: { state: 'conflicts' },
            tasks: [],
        }),
    });

    expect(markup).toContain('It has conflicts with main.');
    expect(markup).not.toContain('Send to Task');
});

test('a pull request Haus cannot reach says so, with one way to GitHub', () => {
    const result = { kind: 'unavailable', reason: 'no-access' } as const;
    const markup = render(
        result,
        <>
            <PullRequestBandControls {...source} />
            <PullRequestPage {...source} />
        </>
    );

    expect(markup).toContain('Haus can’t reach this repository');
    expect(markup.match(/Open on GitHub/g)).toHaveLength(1);
});

test('parts GitHub did not send say so instead of looking empty', () => {
    const markup = render({
        kind: 'page',
        page: testPullRequestPage({ missing: ['checks', 'comments', 'files'] }),
    });

    expect(markup.match(/GitHub did not send all of these\./g)).toHaveLength(3);
    expect(markup).toContain('Settings page');
});

test('a long conversation says it shows only its newest comments', () => {
    const page = testPullRequestPage({ comments: [testPullRequestComment()] });

    expect(render({ kind: 'page', page })).not.toContain('Only the newest');
    expect(render({ kind: 'page', page: { ...page, commentsTruncated: true } })).toMatch(
        /Only the newest (<!-- -->)?1(<!-- -->)? comments are listed here\./
    );
});

test('a pull request Haus can read keeps its way to GitHub in the band', () => {
    const markup = render(
        { kind: 'page', page: testPullRequestPage() },
        <PullRequestBandControls {...source} />
    );

    expect(markup).toContain('Open on GitHub');
});

test('the page is blank until it has something to show', () => {
    expect(render(undefined)).toBe('');
});

function render(
    result: PullRequestPageResult | undefined,
    element: React.ReactNode = <PullRequestPage {...source} />
) {
    const queryClient = new QueryClient();
    if (result) {
        queryClient.setQueryData(
            getQueryKey(hausTrpc.pullRequest.get, { ...source, serverId: server.id }, 'query'),
            result
        );
    }
    return renderWithTrpc(
        <MemoryRouter initialEntries={['/s/acme/pulls/acme/api/42']}>
            <Routes>
                <Route element={<Outlet context={{ server }} />} path="/s/:slug">
                    <Route element={element} path="pulls/:owner/:repo/:number" />
                </Route>
            </Routes>
        </MemoryRouter>,
        queryClient
    );
}
