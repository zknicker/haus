import type { ComputerVault } from '@haus/api';

export interface SecretsCapabilityView {
    canConnect: boolean;
    canDisconnect: boolean;
    canRefresh: boolean;
    detail: string | null;
    status: 'needs-attention' | 'not-connected' | 'ready' | 'unavailable';
    statusLabel: string;
}

export function secretsCapabilityView(input: {
    canUseOnePassword: boolean;
    isOffline: boolean;
    status: ComputerVault | null | 'empty';
}) {
    const { status } = input;
    if (status && status !== 'empty') {
        const manageable = !input.isOffline;
        const items = status.items.length === 1 ? '1 item' : `${status.items.length} items`;
        const actions = {
            canConnect: false,
            canDisconnect: manageable,
            canRefresh: manageable && input.canUseOnePassword,
            detail:
                status.use === 'browser'
                    ? 'Browser autofill'
                    : status.use === 'both'
                      ? `Command-line secrets · ${items} · Browser autofill`
                      : `Command-line secrets · ${items}`,
        };
        if (status.issue === 'runtime-missing' || status.issue === 'token-missing') {
            return {
                ...actions,
                status: 'needs-attention',
                statusLabel:
                    status.issue === 'token-missing' ? 'Reconnect vault' : 'Needs attention',
            } satisfies SecretsCapabilityView;
        }
        if (status.issue === 'keychain-locked') {
            return {
                ...actions,
                status: 'needs-attention',
                statusLabel: 'Keychain locked',
            } satisfies SecretsCapabilityView;
        }
        return {
            ...actions,
            status: 'ready',
            statusLabel: 'Connected',
        } satisfies SecretsCapabilityView;
    }
    const none = { canConnect: false, canDisconnect: false, canRefresh: false, detail: null };
    if (input.isOffline || !status) {
        return {
            ...none,
            status: 'unavailable',
            statusLabel: input.isOffline ? 'Unavailable' : 'Update needed',
        } satisfies SecretsCapabilityView;
    }
    if (!input.canUseOnePassword) {
        return {
            ...none,
            status: 'not-connected',
            statusLabel: 'Connect in Haus for Mac',
        } satisfies SecretsCapabilityView;
    }
    return {
        ...none,
        canConnect: true,
        status: 'not-connected',
        statusLabel: 'Not connected',
    } satisfies SecretsCapabilityView;
}
