import { toast } from '@heroui/react';
import * as React from 'react';
import { useConnectionOauthStart } from '../../../hooks/servers/use-connection-oauth-start.ts';
import { getDesktopBridge } from '../../../lib/desktop-bridge.ts';
import { getHausServerOrigin } from '../../../lib/haus-server.tsx';
import { openExternalLink } from '../../../lib/open-external-link.ts';
import { createAndSignIn, type SignInFlow, signIn } from './connection-sign-in-flow.ts';
import { type McpConnection, mcpOAuthRedirectUrl } from './mcp-server-shared.ts';

export interface ConnectionTrustRequest {
    connection: McpConnection;
    origin: string;
}

export function useConnectionSignIn({
    connected,
    connectionId,
    serverId,
}: {
    connected: boolean;
    connectionId: string;
    serverId: string;
}) {
    const startOAuth = useConnectionOauthStart();
    const [connectingId, setConnectingId] = React.useState<string | null>(null);
    const [failure, setFailure] = React.useState<{ connectionId: string; message: string } | null>(
        null
    );
    const [trustRequest, setTrustRequest] = React.useState<ConnectionTrustRequest | null>(null);
    const [creating, setCreating] = React.useState(false);
    const creatingRef = React.useRef(false);
    if (connectingId === connectionId && connected) {
        setConnectingId(null);
    }

    const flowFor = (targetId: () => string | null) =>
        ({
            onAuthorizing: (connection) => setConnectingId(connection.id),
            onFailed: (message) => {
                const id = targetId();
                if (id) {
                    setFailure({ connectionId: id, message });
                }
                toast.danger('Connection failed', { description: message });
            },
            onTrustRequired: (connection, origin) => setTrustRequest({ connection, origin }),
            openPopup: () => {
                const popup = getDesktopBridge() ? null : window.open('about:blank', '_blank');
                if (popup) {
                    popup.opener = null;
                }
                return popup;
            },
            openUrl: openExternalLink,
            startOAuth: (id, allowAuthorizationServerOrigin) =>
                startOAuth.mutateAsync({
                    allowAuthorizationServerOrigin,
                    connectionId: id,
                    redirectUrl: mcpOAuthRedirectUrl(getHausServerOrigin()),
                    serverId,
                }),
        }) satisfies SignInFlow;

    const begin = (target: McpConnection, allowAuthorizationServerOrigin = false) => {
        setFailure(null);
        void signIn(
            flowFor(() => target.id),
            target,
            allowAuthorizationServerOrigin
        );
    };

    return {
        begin: (target: McpConnection) => begin(target),
        beginCreated: (
            create: () => Promise<McpConnection>,
            onCreated: (connection: McpConnection) => void
        ) => {
            if (creatingRef.current) {
                return;
            }
            creatingRef.current = true;
            setCreating(true);
            setFailure(null);
            let createdId: string | null = null;
            const flow = flowFor(() => createdId ?? connectionId);
            void createAndSignIn(flow, create, (connection) => {
                createdId = connection.id;
                onCreated(connection);
            }).finally(() => {
                creatingRef.current = false;
                setCreating(false);
            });
        },
        confirmTrust: () => {
            if (trustRequest) {
                begin(trustRequest.connection, true);
            }
        },
        connecting: connectingId === connectionId,
        dismissTrust: () => setTrustRequest(null),
        retryMessage: failure?.connectionId === connectionId ? failure.message : null,
        starting: creating || startOAuth.isPending,
        trustRequest,
    };
}

export type ConnectionSignIn = ReturnType<typeof useConnectionSignIn>;
