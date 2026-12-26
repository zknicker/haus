/**
 * An App place's `path` holds UI labels exactly as rendered. A segment in
 * parentheses names a generic choice, such as "(your device)"; every other
 * segment is covered by an anchor that scripts/manual-app-places.test.ts
 * resolves against App source, so a renamed or removed control fails CI.
 */
export type AppPlaceRole = 'anyone' | 'attacher' | 'owner-or-admin' | 'owner';

export type AppArea =
    | 'you'
    | 'people-and-agents'
    | 'channels'
    | 'projects'
    | 'agent-setup'
    | 'connections-and-computers'
    | 'server';

export interface AppPlace {
    anchors: readonly AppPlaceAnchor[];
    area: AppArea;
    note?: string;
    path: readonly string[];
    task: string;
    who: AppPlaceRole;
}

export type AppPlaceAnchor =
    | { kind: 'settings-section'; id: string }
    | { kind: 'captain-setting'; id: string }
    | { kind: 'page'; path: string }
    | { kind: 'label'; file: string; text: string };

/** Source files and anchors several places share, so a moved label is fixed in one spot. */
export const channelActionsMenu = 'features/servers/chat/channel-actions-menu.tsx';
export const agentTriggers = 'features/members/agent-profile/agent-triggers.tsx';
export const triggerManageGroup = 'features/members/agent-profile/trigger-manage-group.tsx';
export const computersGroup = 'features/computers/devices-page.tsx';
export const secretsRow = 'features/computers/secrets-capability-row.tsx';

export function label(file: string, text: string) {
    return { kind: 'label', file: `apps/website/src/${file}`, text } satisfies AppPlaceAnchor;
}

export function settingsEntry() {
    return label('features/shell/sidebar-settings-action.tsx', 'Settings');
}

export function settingsSection(id: string) {
    return { kind: 'settings-section', id } satisfies AppPlaceAnchor;
}

export function projectSettings() {
    return [settingsEntry(), settingsSection('projects')] satisfies AppPlaceAnchor[];
}

export function projectSection(name: 'connections' | 'general') {
    return `features/settings/projects/project-${name}-section.tsx`;
}

export function captainSetting(id: string) {
    return { kind: 'captain-setting', id } satisfies AppPlaceAnchor;
}

/** The Captain panel beside a Captain's chat. */
export function captainPanel() {
    return [
        label('features/agent-panel/agent-panel.tsx', 'Captain panel'),
        { kind: 'page', path: 'captain/:agentId' },
    ] satisfies AppPlaceAnchor[];
}

export function channelActions() {
    return label('features/servers/chat/channel-actions.tsx', 'Channel actions');
}

export function computers() {
    return label(computersGroup, 'Devices');
}

export function secrets() {
    return label('features/computers/computer-tools-section.tsx', 'Tools');
}
