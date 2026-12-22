import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link, Outlet, RouterProvider } from 'react-router-dom';
import { AgentProfileLink } from '../../features/members/agent-profile-link.tsx';
import { usePressNavigation } from '../../hooks/shell/use-press-navigation.ts';
import { TrpcTestProvider } from '../../test-support/trpc-test-provider.tsx';
import { AgentProfileRoute } from './agent-page.tsx';

const sectionRoute = '/s/dev/agents/agt_1/automations';

const router = createBrowserRouter([
    {
        path: '/s/:slug',
        element: (
            <TrpcTestProvider>
                <Outlet context={{ server: { id: 'srv_1', role: 'owner', slug: 'dev' } }} />
            </TrpcTestProvider>
        ),
        children: [
            { path: 'chats/:chatId', element: <Chat /> },
            { path: 'captain/:agentId', element: <p>Captain chat</p> },
            { path: 'agents/:agentId/:section', element: <AgentProfileRoute /> },
        ],
    },
]);

function Chat() {
    const [renders, setRenders] = React.useState(0);
    const pressRef = usePressNavigation(sectionRoute);
    return (
        <>
            <button onClick={() => setRenders(renders + 1)} type="button">
                Rendered {renders}
            </button>
            <AgentProfileLink agentId="agt_1" drill="automations">
                Agent link
            </AgentProfileLink>
            <Link ref={pressRef} to={sectionRoute}>
                Section route
            </Link>
        </>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(<RouterProvider router={router} />);
}
