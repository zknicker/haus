import { matchPath } from 'react-router-dom';
import { serverRoute } from '../servers/server-routes.ts';

export function captainChatRoute(slug: string, agentId: string) {
    return `${serverRoute(slug)}/captain/${encodeURIComponent(agentId)}`;
}

export function captainIdOfRoute(slug: string, pathname: string) {
    return matchPath(`${serverRoute(slug)}/captain/:agentId`, pathname)?.params.agentId ?? null;
}
