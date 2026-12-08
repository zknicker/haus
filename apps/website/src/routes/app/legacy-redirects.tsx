import { Navigate, useLocation, useParams } from 'react-router-dom';
import { redirectRetiredRoute } from '../../features/servers/retired-routes.ts';
import {
    agentProfileRoute,
    serverRoute,
    settingsHumanRoute,
} from '../../features/servers/server-routes.ts';

export function LegacyComputersRedirect() {
    const location = useLocation();
    return <Navigate replace to={`../settings/computers${location.search}`} />;
}

export function LegacyMemberRedirect({ kind }: { kind: 'agents' | 'humans' }) {
    const { agentId, userId } = useParams();
    const location = useLocation();
    if (kind === 'humans') {
        return (
            <Navigate replace to={settingsHumanRoute(slugFrom(location.pathname), userId ?? '')} />
        );
    }
    const tab = location.pathname.split(`/agents/${agentId}/`)[1]?.split('/')[0];
    return (
        <Navigate
            replace
            to={agentProfileRoute(slugFrom(location.pathname), agentId ?? '', tab || 'home')}
        />
    );
}

function slugFrom(pathname: string) {
    return pathname.split('/')[2] ?? '';
}

export function RetiredPageRedirect() {
    const location = useLocation();
    return (
        <Navigate
            replace
            to={redirectRetiredRoute(location) ?? serverRoute(slugFrom(location.pathname))}
        />
    );
}

export function AgentHomeRedirect() {
    return <Navigate replace to="home" />;
}
