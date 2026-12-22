import { appProtocolHeaders, appProtocolVersion } from '@haus/api/app-protocol';
import { callsSentAlone } from '@haus/api/calls-sent-alone';
import {
    createTRPCClient,
    createWSClient,
    httpBatchLink,
    httpLink,
    splitLink,
    TRPCClientError,
    type TRPCWebSocketClient,
    wsLink,
} from '@trpc/client';
import type { HausRouter } from '../../../server/src/haus-api/router.ts';
import { type HearAnswer, realtimeMarkLink } from './realtime-mark-link.ts';

export type HausServerConnectionState = 'connected' | 'connecting' | 'reconnecting';

export interface HausConnection {
    client: ReturnType<typeof createTRPCClient<HausRouter>>;
    wsClient: TRPCWebSocketClient;
}

export interface HausConnectionOptions {
    hearAnswer: HearAnswer;
    onConnectionState: (state: HausServerConnectionState) => void;
    origin: string;
    productVersion: string;
    readAccessToken: () => Promise<string | null>;
    WebSocket?: typeof WebSocket;
}

const socketKeepAlive = { enabled: true, intervalMs: 15_000, pongTimeoutMs: 5000 };

const socketContext = { socket: true } as const;

export function createHausConnection({
    hearAnswer,
    onConnectionState,
    origin,
    productVersion,
    readAccessToken,
    WebSocket,
}: HausConnectionOptions) {
    const httpUrl = new URL('/trpc', origin).toString();
    const socketUrl = new URL('/trpc', origin);

    socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';

    const wsClient = createWSClient({
        connectionParams: async () => {
            const token = await readAccessToken();
            return {
                appProtocolVersion: String(appProtocolVersion),
                ...(token ? { sessionToken: token } : {}),
                productVersion,
            };
        },
        keepAlive: socketKeepAlive,
        onClose: () => onConnectionState('reconnecting'),
        onOpen: () => onConnectionState('connected'),
        url: socketUrl.toString(),
        ...(WebSocket ? { WebSocket } : {}),
    });

    const headers = async () => {
        const token = await readAccessToken();
        return {
            [appProtocolHeaders.productVersion]: productVersion,
            [appProtocolHeaders.protocolVersion]: String(appProtocolVersion),
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        };
    };
    return {
        client: createTRPCClient<HausRouter>({
            links: [
                realtimeMarkLink(hearAnswer),
                splitLink({
                    condition: (operation) =>
                        operation.type === 'subscription' || operation.context.socket === true,
                    false: splitLink({
                        condition: (operation) => callsSentAlone.has(operation.path),
                        false: httpBatchLink({ headers, methodOverride: 'POST', url: httpUrl }),
                        true: httpLink({ headers, methodOverride: 'POST', url: httpUrl }),
                    }),
                    true: wsLink({ client: wsClient }),
                }),
            ],
        }),
        wsClient,
    } satisfies HausConnection;
}

export async function refreshHausSession(connection: HausConnection, token: string) {
    if (connection.wsClient.connection?.state !== 'open') {
        return;
    }
    try {
        await connection.client.session.refresh.mutate(
            { sessionToken: token },
            { context: socketContext }
        );
    } catch (error) {
        if (error instanceof TRPCClientError && error.data?.code) {
            throw error;
        }
    }
}

export function reconnectHausSession(wsClient: TRPCWebSocketClient) {
    wsClient.connection?.ws?.close();
}
