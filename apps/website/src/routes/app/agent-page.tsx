import * as React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import {
    agentPanelKey,
    captainViewForSection,
} from '../../features/agent-panel/agent-panel-model.ts';
import { showAgentPanel } from '../../features/agent-panel/agent-panel-store.ts';
import { captainChatRoute } from '../../features/agent-panel/captain-chat-route.ts';
import { useServerContext } from '../../features/servers/server-context.ts';

export function AgentProfileRoute() {
    const { agentId = '', section } = useParams();
    const { server } = useServerContext();
    const { role } = server;
    React.useLayoutEffect(() => {
        showAgentPanel(
            agentPanelKey({ agentId, kind: 'captain' }),
            captainViewForSection(section, role)
        );
    }, [agentId, role, section]);
    return <Navigate replace to={captainChatRoute(server.slug, agentId)} />;
}
