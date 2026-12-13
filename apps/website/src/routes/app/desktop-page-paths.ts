import {
    getArtifactPanelTargetKey,
    type HausResourceTarget,
} from '../../features/chats/haus-resource-link.ts';
import { serverRoute } from '../../features/servers/server-routes.ts';

export type ArtifactPageTarget = HausResourceTarget & { agentId: string };

export function filesPagePath(slug: string, chatId: string) {
    return `${serverRoute(slug)}/files/${encodeURIComponent(chatId)}`;
}

export function artifactPagePath(slug: string, target: ArtifactPageTarget, title?: string) {
    const path = `${serverRoute(slug)}/artifacts/${encodeURIComponent(getArtifactPanelTargetKey(target))}`;
    return title ? `${path}?title=${encodeURIComponent(title)}` : path;
}

export function windowSeedPath(location: { pathname: string; search: string }, slug: string) {
    const base = serverRoute(slug);
    const ours = location.pathname === base || location.pathname.startsWith(`${base}/`);
    return ours ? `${location.pathname}${location.search}` : null;
}

export function parseArtifactPageKey(key: string) {
    const kindEnd = key.indexOf(':');
    const agentEnd = key.indexOf(':', kindEnd + 1);
    if (kindEnd < 1 || agentEnd <= kindEnd + 1) {
        return null;
    }
    const kind = key.slice(0, kindEnd);
    const agentId = key.slice(kindEnd + 1, agentEnd);
    const path = key.slice(agentEnd + 1);
    switch (kind) {
        case 'drivePage':
            return parseDrivePageKey(agentId, path);
        case 'workspaceFile':
            return (
                path.trim() ? { agentId, kind, path } : null
            ) satisfies ArtifactPageTarget | null;
        case 'workspaceDirectory':
            return { agentId, kind, path } satisfies ArtifactPageTarget | null;
        case 'workspaceRoot':
            return (
                path === '' ? { agentId, kind, path } : null
            ) satisfies ArtifactPageTarget | null;
        default:
            return null;
    }
}

function parseDrivePageKey(agentId: string, rest: string) {
    const revisionEnd = rest.indexOf(':');
    const path = rest.slice(revisionEnd + 1);
    if (revisionEnd < 0 || !path.trim()) {
        return null;
    }
    const revisionId = rest.slice(0, revisionEnd);
    const target: ArtifactPageTarget = revisionId
        ? { agentId, kind: 'drivePage', path, revisionId }
        : { agentId, kind: 'drivePage', path };
    return target;
}
