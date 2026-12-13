import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import type { RunnerModelConnection } from '@haus/api';

export const farFuture = 4_102_444_800_000;
export const xaiKey: RunnerModelConnection = {
    credential: { key: 'xai-connection-key', kind: 'api-key' },
    credentialVersion: 1,
    id: 'mc_xai',
    label: 'xAI key',
    provider: 'xai',
    serverId: 'srv_1',
    webSearch: true,
};

export function chatgptPlan(
    access: string,
    refresh: string,
    expires: number,
    credentialVersion = 1
) {
    const connection: RunnerModelConnection = {
        credential: {
            credential: { access, accountId: 'acct_1', expires, refresh },
            kind: 'oauth',
        },
        credentialVersion,
        id: 'mc_chatgpt',
        label: 'Plus',
        provider: 'chatgpt',
        serverId: 'srv_1',
        webSearch: true,
    };
    return connection;
}

export function answered(seen: (string | undefined)[], text: string) {
    return (_context: unknown, options: { apiKey?: string } | undefined) => {
        seen.push(options?.apiKey);
        return fauxAssistantMessage([fauxText(text)]);
    };
}

export function refused(detail: string) {
    return fauxAssistantMessage([], { errorMessage: detail, stopReason: 'error' });
}
