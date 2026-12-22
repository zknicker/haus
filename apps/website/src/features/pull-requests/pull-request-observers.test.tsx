import { expect, test } from 'bun:test';
import { getQueryKey } from '@trpc/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { createCallHarness } from '../../test-support/trpc-call-harness.tsx';
import { PullRequestPage } from './pull-request-page.tsx';
import { testPullRequestPage } from './pull-request.fixture.ts';

installRealtimeTestDom();

test('one observer rereads a page while GitHub is still checking it', async () => {
    const source = { number: 42, repository: 'acme/api' };
    const queryKey = getQueryKey(
        hausTrpc.pullRequest.get,
        { ...source, serverId: 'srv_1' },
        'query'
    );
    const harness = createCallHarness();
    harness.queryClient.setQueryData(queryKey, {
        kind: 'page',
        page: testPullRequestPage({ mergeability: { state: 'checking' } }),
    });
    const mounted = await harness.mount(
        <MemoryRouter>
            <Routes>
                <Route element={<Outlet context={{ server: { id: 'srv_1' } }} />}>
                    <Route element={<PullRequestPage {...source} />} index />
                </Route>
            </Routes>
        </MemoryRouter>
    );
    const query = harness.queryClient.getQueryCache().find({ exact: true, queryKey });
    expect(query?.getObserversCount()).toBe(1);
    await mounted.unmount();
});
