export const serversRoute = '/s';

export function serverRoute(slug: string) {
    return `${serversRoute}/${slug}`;
}

export const homeCaptainParam = 'captain';

export function homeRoute(slug: string, captainId: string | null) {
    return captainId
        ? `${serverRoute(slug)}?${homeCaptainParam}=${encodeURIComponent(captainId)}`
        : serverRoute(slug);
}

export function serverSearchRoute(slug: string, query?: string) {
    const route = `${serverRoute(slug)}/search`;
    return query ? `${route}?q=${encodeURIComponent(query)}` : route;
}

export function serverChatRoute(slug: string, chatId: string) {
    return `${serverRoute(slug)}/chats/${encodeURIComponent(chatId)}`;
}

export function serverChatMessageRoute(slug: string, chatId: string, messageId: string) {
    return `${serverChatRoute(slug, chatId)}?${chatMessageParam}=${encodeURIComponent(messageId)}`;
}

export const chatMessageParam = 'message';

export function serverArchivedChatsRoute(slug: string) {
    return serverSettingsSectionRoute(slug, 'archived');
}

export function inboxRoute(slug: string) {
    return `${serverRoute(slug)}/inbox`;
}

export function activityRoute(slug: string) {
    return `${serverRoute(slug)}/activity`;
}

export function driveRoute(slug: string) {
    return `${serverRoute(slug)}/artifacts`;
}

export function tasksRoute(slug: string) {
    return `${serverRoute(slug)}/tasks`;
}

export function taskRoute(slug: string, shortId: string) {
    return `${tasksRoute(slug)}/${encodeURIComponent(shortId)}`;
}

export function issuesRoute(slug: string) {
    return `${serverRoute(slug)}/issues`;
}

export function issueRoute(slug: string, code: string) {
    return `${issuesRoute(slug)}/${encodeURIComponent(code)}`;
}

export function pullRequestRoute(
    slug: string,
    { number, repository }: { number: number; repository: string }
) {
    const [owner = '', repo = ''] = repository.split('/');
    return `${serverRoute(slug)}/pulls/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${number}`;
}

export function usageRoute(
    slug: string,
    filters: { agentId?: string; computerId?: string; runtimeId?: string } = {}
) {
    const query = new URLSearchParams();
    if (filters.agentId) {
        query.set('agent', filters.agentId);
    }
    if (filters.computerId) {
        query.set('computer', filters.computerId);
    }
    if (filters.runtimeId) {
        query.set('runtime', filters.runtimeId);
    }
    const suffix = query.toString();
    return `${serverSettingsRoute(slug)}/usage${suffix ? `?${suffix}` : ''}`;
}

export function serverComputersRoute(slug: string) {
    return `${serverSettingsRoute(slug)}/computers`;
}

export function serverComputerRoute(slug: string, computerId: string) {
    return `${serverComputersRoute(slug)}/${encodeURIComponent(computerId)}`;
}

export function serverSettingsRoute(slug: string) {
    return `${serverRoute(slug)}/settings`;
}

export function agentProfileRoute(slug: string, agentId: string, section = 'home') {
    return `${serverRoute(slug)}/agents/${encodeURIComponent(agentId)}/${section}`;
}

export function settingsHumanRoute(slug: string, userId: string) {
    return `${serverSettingsSectionRoute(slug, 'members')}/humans/${encodeURIComponent(userId)}`;
}

export function settingsConnectionRoute(slug: string, connectionId: string) {
    return `${serverSettingsSectionRoute(slug, 'connections')}/${encodeURIComponent(connectionId)}`;
}

export function settingsProjectRoute(slug: string, projectId: string) {
    return `${serverSettingsSectionRoute(slug, 'projects')}/${encodeURIComponent(projectId)}`;
}

export function serverSettingsSectionRoute(slug: string, section: string) {
    return `${serverSettingsRoute(slug)}/${section}`;
}

export function invitationRoute(token: string) {
    return `/invite/${token}`;
}

export function invitationLink(token: string, appOrigin = hausAppOrigin()) {
    return appLink(invitationRoute(token), appOrigin);
}

export function appLink(route: string, appOrigin = hausAppOrigin()) {
    return new URL(route, appOrigin).toString();
}

function hausAppOrigin() {
    const configured = import.meta.env.VITE_HAUS_APP_ORIGIN;

    if (configured) {
        return configured;
    }

    if (window.location.origin !== 'null') {
        return window.location.origin;
    }

    throw new Error(
        'VITE_HAUS_APP_ORIGIN is required to create absolute App links in the desktop App.'
    );
}
