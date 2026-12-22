import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { HomeRepoPickers, repoLabel } from './home-repo-pickers.tsx';

const serverId = 'srv_1';

test('people who may add a repository find it in the list, after the repositories', () => {
    const options = render(true);
    expect(options).toEqual(['No repo', 'acme/web', 'Add repository']);
});

test('members choose from the repositories alone', () => {
    expect(render(false)).toEqual(['No repo', 'acme/web']);
});

test('the picked repository shows its owner only when two share a name', () => {
    const repos = [{ repository: 'acme/web' }, { repository: 'acme/api' }];
    expect(repoLabel('acme/web', repos)).toBe('web');
    expect(repoLabel('acme/web', [...repos, { repository: 'octo/web' }])).toBe('acme/web');
});

function render(canManage: boolean) {
    const queryClient = new QueryClient();
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    createTRPCQueryUtils({ client, queryClient }).repo.list.setData(
        { serverId },
        { canManage, repos: [{ devices: [], repository: 'acme/web' }] }
    );
    const server = { id: serverId, role: canManage ? 'admin' : 'member', slug: 'acme' };
    const html = renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>
                    <Routes>
                        <Route element={<Outlet context={{ server }} />}>
                            <Route
                                element={
                                    <HomeRepoPickers
                                        choice={{ ref: null, repo: null }}
                                        onChange={() => undefined}
                                        serverId={serverId}
                                    />
                                }
                                path="*"
                            />
                        </Route>
                    </Routes>
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
    return [...html.matchAll(/<option[^>]*>(\w[^<]*)</gu)].map((match) => match[1]);
}
