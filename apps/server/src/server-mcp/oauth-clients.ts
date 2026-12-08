import type { McpPreset } from '@haus/api';
import type { OAuthClientInformation } from '@modelcontextprotocol/client';

export interface ConfiguredOAuthClient {
    authorizationServerOrigins: readonly string[];
    clientIdVariable: string;
    clientSecretVariable: string;
    label: string;
    scope: string | undefined;
    scopeOverridesResource: boolean;
    tokenEndpointAuthMethod: 'client_secret_basic' | 'client_secret_post';
}

const configuredOAuthClients: Partial<Record<McpPreset, ConfiguredOAuthClient>> = {
    // WARNING: GitHub lists no token auth methods; its token endpoint wants the secret in the form body.
    github: {
        authorizationServerOrigins: ['https://github.com'],
        clientIdVariable: 'HAUS_GITHUB_APP_CLIENT_ID',
        clientSecretVariable: 'HAUS_GITHUB_APP_CLIENT_SECRET',
        label: 'GitHub',
        scope: undefined,
        scopeOverridesResource: false,
        tokenEndpointAuthMethod: 'client_secret_post',
    },
    'google-calendar': {
        authorizationServerOrigins: [
            'https://accounts.google.com',
            'https://oauth2.googleapis.com',
        ],
        clientIdVariable: 'HAUS_GOOGLE_OAUTH_CLIENT_ID',
        clientSecretVariable: 'HAUS_GOOGLE_OAUTH_CLIENT_SECRET',
        label: 'Google Calendar',
        scope: 'https://www.googleapis.com/auth/calendar',
        scopeOverridesResource: false,
        tokenEndpointAuthMethod: 'client_secret_basic',
    },
};

export function configuredOAuthClient(preset: McpPreset | null): ConfiguredOAuthClient | undefined {
    return preset ? configuredOAuthClients[preset] : undefined;
}

export function configuredOAuthClientInformation(
    client: ConfiguredOAuthClient
): OAuthClientInformation {
    const clientId = process.env[client.clientIdVariable]?.trim();
    const clientSecret = process.env[client.clientSecretVariable]?.trim();
    if (!(clientId && clientSecret)) {
        throw new Error(`The Haus Server ${client.label} OAuth client is unavailable.`);
    }
    return { client_id: clientId, client_secret: clientSecret };
}
