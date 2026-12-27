import { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { SidebarNavigateProvider } from '../../hooks/shell/sidebar-navigate.tsx';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { TrpcTestProvider } from '../../test-support/trpc-test-provider.tsx';
import { fixtureServerId, openDecisionFixture } from '../decisions/open-decision.fixture.ts';
import { CapySidebarNav } from './capy-sidebar-nav.tsx';

const queryClient = new QueryClient();
queryClient.setQueryData(
    getQueryKey(hausTrpc.decision.listOpen, { serverId: fixtureServerId }, 'query'),
    location.search === '?pending'
        ? [openDecisionFixture('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?')]
        : []
);
const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(
        <TrpcTestProvider queryClient={queryClient}>
            <BrowserRouter>
                <SidebarNavigateProvider>
                    <CapySidebarNav serverId={fixtureServerId} slug="render" />
                </SidebarNavigateProvider>
            </BrowserRouter>
        </TrpcTestProvider>
    );
}
