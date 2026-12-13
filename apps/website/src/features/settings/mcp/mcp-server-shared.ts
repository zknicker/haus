import { isMcpBearerTokenPreset, type McpIcon, type McpPreset } from '@haus/api';
export interface McpConnection {
    accountLabel: string | null;
    projects: Array<{ id: string; name: string }>;
    auth: 'headers' | 'none' | 'oauth';
    builtIn: boolean;
    connected: boolean;
    headerNames: string[];
    icon: McpIcon | null;
    id: string;
    name: string;
    preset: McpPreset | null;
    summary: string | null;
    url: string;
}
export interface McpConnectionSaveInput {
    auth: 'headers' | 'none' | 'oauth';
    headers?: Record<string, string>;
    name: string;
    oauthClientId?: string;
    oauthClientSecret?: string;
    oauthScopes?: string[];
    url: string;
}

export interface SecretDraftEntry {
    key: string;
    name: string;
    value: string;
}

export interface McpConnectionDraft {
    auth: 'headers' | 'none' | 'oauth';
    headers: SecretDraftEntry[];
    name: string;
    oauthClientId: string;
    oauthClientSecret: string;
    oauthScopes: string;
    url: string;
}

export function connectionStatusLabel(
    connection: Pick<McpConnection, 'auth' | 'connected'> & { preset?: McpPreset | null }
) {
    if (connection.preset === 'skool') {
        return connection.connected ? 'Account connected' : 'Sign in required';
    }
    if (isMcpBearerTokenPreset(connection.preset ?? null)) {
        return connection.connected ? 'Token saved' : 'Token required';
    }
    if (connection.auth === 'oauth') {
        return connection.connected ? 'Account connected' : 'Sign in required';
    }
    if (connection.auth === 'headers') {
        return connection.connected ? 'Credentials saved' : 'Credentials required';
    }
    return connection.connected ? 'Ready' : 'Unavailable';
}

export function createConnectionDraft() {
    return {
        auth: 'none',
        headers: [],
        name: '',
        oauthClientId: '',
        oauthClientSecret: '',
        oauthScopes: '',
        url: '',
    } satisfies McpConnectionDraft;
}

export function buildSaveInput(draft: McpConnectionDraft) {
    const headers = toSecretRecord(draft.headers);
    return {
        auth: draft.auth,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        name: draft.name.trim(),
        oauthClientId: draft.auth === 'oauth' ? draft.oauthClientId.trim() || undefined : undefined,
        oauthClientSecret:
            draft.auth === 'oauth' ? draft.oauthClientSecret || undefined : undefined,
        oauthScopes: draft.auth === 'oauth' ? splitArgs(draft.oauthScopes) : undefined,
        url: draft.url.trim(),
    } satisfies McpConnectionSaveInput;
}

export function createSecretDraftEntry() {
    return { key: crypto.randomUUID(), name: '', value: '' } satisfies SecretDraftEntry;
}

export function splitArgs(value: string) {
    return value.split(/\s+/u).filter(Boolean);
}

export function toSecretRecord(entries: SecretDraftEntry[]) {
    return Object.fromEntries(
        entries
            .map((entry) => [entry.name.trim(), entry.value] as const)
            .filter(([name]) => name.length > 0)
    );
}

export function mcpOAuthRedirectUrl(serverOrigin: string) {
    const url = new URL('/mcp/oauth/callback', serverOrigin);
    if (url.hostname === 'localhost') {
        url.hostname = '127.0.0.1';
    }
    return url.toString();
}
