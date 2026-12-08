import type { McpOAuthStartResult } from '@haus/api';
import type { McpConnection } from './mcp-server-shared.ts';

export interface SignInPopup {
    close: () => void;
    location: { href: string };
}

export interface SignInFlow {
    onAuthorizing: (connection: McpConnection) => void;
    onFailed: (message: string) => void;
    onTrustRequired: (connection: McpConnection, origin: string) => void;
    openPopup: () => SignInPopup | null;
    openUrl: (url: string) => void;
    startOAuth: (
        connectionId: string,
        allowAuthorizationServerOrigin: boolean
    ) => Promise<McpOAuthStartResult>;
}

export function signIn(
    flow: SignInFlow,
    connection: McpConnection,
    allowAuthorizationServerOrigin = false
): Promise<void> {
    const popup = flow.openPopup();
    return authorize(flow, popup, connection, allowAuthorizationServerOrigin);
}

export async function createAndSignIn(
    flow: SignInFlow,
    create: () => Promise<McpConnection>,
    onCreated: (connection: McpConnection) => void
): Promise<void> {
    const popup = flow.openPopup();
    let connection: McpConnection;
    try {
        connection = await create();
    } catch (cause) {
        popup?.close();
        flow.onFailed(failureMessage(cause));
        return;
    }
    onCreated(connection);
    await authorize(flow, popup, connection, false);
}

async function authorize(
    flow: SignInFlow,
    popup: SignInPopup | null,
    connection: McpConnection,
    allowAuthorizationServerOrigin: boolean
): Promise<void> {
    try {
        const result = await flow.startOAuth(connection.id, allowAuthorizationServerOrigin);
        if (result.status === 'trust-required') {
            popup?.close();
            flow.onTrustRequired(connection, result.authorizationServerOrigin);
            return;
        }
        flow.onAuthorizing(connection);
        if (popup) {
            popup.location.href = result.authorizationUrl;
        } else {
            flow.openUrl(result.authorizationUrl);
        }
    } catch (cause) {
        popup?.close();
        flow.onFailed(failureMessage(cause));
    }
}

function failureMessage(cause: unknown): string {
    return cause instanceof Error ? cause.message : 'Try again.';
}
