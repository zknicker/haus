import type { AgentRuntimeBrowserSettings } from '@haus/api';

export type BrowserCapabilityStatus =
    | 'attention'
    | 'checking'
    | 'not-configured'
    | 'off'
    | 'ready'
    | 'unavailable';
export interface BrowserCapabilityView {
    canConfigure: boolean;
    canDisable: boolean;
    canEnable: boolean;
    detail: string | null;
    status: BrowserCapabilityStatus;
    statusLabel: string;
}

export const browserCheckingView: BrowserCapabilityView = {
    canConfigure: false,
    canDisable: false,
    canEnable: false,
    detail: null,
    status: 'checking',
    statusLabel: 'Checking',
};

export function browserCapabilityView({
    settings,
}: {
    settings: AgentRuntimeBrowserSettings | null;
}) {
    if (!settings) {
        return {
            canConfigure: false,
            canDisable: false,
            canEnable: false,
            detail: null,
            status: 'unavailable',
            statusLabel: 'Unavailable',
        } satisfies BrowserCapabilityView;
    }
    const selected = settings.browsers.find(
        (browser) =>
            browser.userDataDir === settings.connection?.userDataDir &&
            browser.applicationPath === settings.connection.applicationPath
    );
    const actions = {
        canConfigure: true,
        canDisable: settings.enabled,
        canEnable: settings.configured && !settings.enabled && Boolean(selected?.available),
        detail: null,
    };
    if (!settings.configured) {
        return {
            ...actions,
            status: 'not-configured',
            statusLabel: 'Not configured',
        } satisfies BrowserCapabilityView;
    }
    if (!settings.enabled) {
        return {
            ...actions,
            status: 'off',
            statusLabel: 'Disconnected',
        } satisfies BrowserCapabilityView;
    }
    if (settings.status?.state !== 'healthy') {
        return {
            ...actions,
            status: 'attention',
            statusLabel: 'Unavailable',
        } satisfies BrowserCapabilityView;
    }
    return {
        ...actions,
        detail: selected?.name ?? null,
        status: 'ready',
        statusLabel: 'Connected',
    } satisfies BrowserCapabilityView;
}
