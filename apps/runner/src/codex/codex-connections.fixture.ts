import type { ModelOAuthCredential, RunnerModelConnection } from '@haus/api';

export function chatGptToken(name: string, accountId = 'acct_1') {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return [
        part({ alg: 'none' }),
        part({
            exp: 4_000_000_000,
            'https://api.openai.com/auth': {
                chatgpt_account_id: accountId,
                chatgpt_plan_type: 'pro',
                chatgpt_user_id: 'user_1',
            },
            name,
        }),
        `signature-${name}`,
    ].join('.');
}

export function chatGptConnection(name: string, accountId = 'acct_1') {
    const connection: RunnerModelConnection = {
        credential: {
            credential: {
                access: chatGptToken(name, accountId),
                accountId,
                expires: 4_000_000_000_000,
                refresh: `refresh-${name}`,
            },
            kind: 'oauth',
        },
        credentialVersion: 1,
        id: 'mc_chatgpt',
        label: 'ChatGPT',
        provider: 'chatgpt',
        serverId: 'srv_1',
        webSearch: true,
    };
    return connection;
}

export function apiKeyConnection(key: string) {
    const connection: RunnerModelConnection = {
        ...chatGptConnection('unused'),
        credential: { key, kind: 'api-key' },
    };
    return connection;
}

export function chatGptPlan(
    credential: ModelOAuthCredential,
    overrides: Partial<Pick<RunnerModelConnection, 'credentialVersion' | 'label'>> = {}
) {
    const connection: RunnerModelConnection = {
        ...chatGptConnection('unused'),
        credential: { credential, kind: 'oauth' },
        ...overrides,
    };
    return connection;
}

export function chatGptCredential(name: string, expires = 4_000_000_000_000) {
    const credential: ModelOAuthCredential = {
        access: chatGptToken(name),
        accountId: 'acct_1',
        expires,
        refresh: `refresh-${name}`,
    };
    return credential;
}

export const chatGptRun = { modelConnectionId: 'mc_chatgpt', modelId: 'gpt-6.2-sol' };
