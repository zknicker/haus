import { expect, test } from 'bun:test';
import type { PullRequestPageResult } from '@haus/api';
import { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { ReferenceMarkdown } from '../mentions/reference-markdown.tsx';

const url = 'https://github.com/Acme/API/pull/42';

test('a pull request an Agent links opens its page in Haus', () => {
    const markup = render(undefined);

    expect(markup).toContain('href="/s/acme/pulls/acme/api/42"');
    expect(markup).toContain('aria-label="Open pull request #42"');
    expect(markup).not.toContain('target="_blank"');
});

test('a pull request Haus cannot read still opens only its page in Haus', () => {
    const markup = render({ kind: 'unavailable', reason: 'no-access' });

    expect(markup).toContain('href="/s/acme/pulls/acme/api/42"');
    expect(markup).not.toContain('target="_blank"');
});

function render(known: PullRequestPageResult | undefined) {
    const queryClient = new QueryClient();
    if (known) {
        queryClient.setQueryData(
            getQueryKey(
                hausTrpc.pullRequest.get,
                { number: 42, repository: 'acme/api', serverId: 'srv_1' },
                'query'
            ),
            known
        );
    }
    return renderWithTrpc(
        <MemoryRouter initialEntries={['/s/acme/chats/cht_1']}>
            <Routes>
                <Route
                    element={
                        <ReferenceMarkdown content={`Opened ${url} for this.`} serverId="srv_1" />
                    }
                    path="/s/:slug/chats/:chatId"
                />
            </Routes>
        </MemoryRouter>,
        queryClient
    );
}
