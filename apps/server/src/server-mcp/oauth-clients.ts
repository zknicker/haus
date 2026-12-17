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
    github: {
        authorizationServerOrigins: ['https://github.com'],
        clientIdVariable: 'HAUS_GITHUB_APP_CLIENT_ID',
        clientSecretVariable: 'HAUS_GITHUB_APP_CLIENT_SECRET',
        label: 'GitHub',
        scope: undefined,
        scopeOverridesResource: false,
        tokenEndpointAuthMethod: 'client_secret_post',
    },
    gmail: googleClient('Gmail', ['gmail.readonly', 'gmail.compose', 'gmail.modify']),
    'google-calendar': googleClient('Google Calendar', [
        'calendar.calendarlist.readonly',
        'calendar.events.freebusy',
        'calendar.events.readonly',
        'calendar.events',
    ]),
};

function googleClient(label: string, scopes: string[]) {
    return {
        authorizationServerOrigins: [
            'https://accounts.google.com',
            'https://oauth2.googleapis.com',
        ],
        clientIdVariable: 'HAUS_GOOGLE_OAUTH_CLIENT_ID',
        clientSecretVariable: 'HAUS_GOOGLE_OAUTH_CLIENT_SECRET',
        label,
        scope: scopes.map((scope) => 'https://www.googleapis.com/auth/' + scope).join(' '),
        scopeOverridesResource: true,
        tokenEndpointAuthMethod: 'client_secret_basic',
    } satisfies ConfiguredOAuthClient;
}

export function isGoogleWorkspace(preset: McpPreset | null) {
    return preset === 'gmail' || preset === 'google-calendar';
}

export function configuredOAuthClient(preset: McpPreset | null) {
    return (preset ? configuredOAuthClients[preset] : undefined) satisfies
        | ConfiguredOAuthClient
        | undefined;
}

export function configuredOAuthClientInformation(client: ConfiguredOAuthClient) {
    const clientId = process.env[client.clientIdVariable]?.trim();
    const clientSecret = process.env[client.clientSecretVariable]?.trim();
    if (!(clientId && clientSecret)) {
        throw new Error(`The Haus Server ${client.label} OAuth client is unavailable.`);
    }
    return { client_id: clientId, client_secret: clientSecret } satisfies OAuthClientInformation;
}
