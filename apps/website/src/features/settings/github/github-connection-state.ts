import type { McpConnection } from '@haus/api';

export type GithubConnectionState =
    | { kind: 'loading' }
    | { kind: 'error'; message: string }
    | { kind: 'not-added' }
    | { connection: McpConnection; kind: 'signed-out' }
    | { connection: McpConnection; kind: 'connecting' }
    | { connection: McpConnection; kind: 'connected' };

export function githubConnectionState(input: {
    connecting: boolean;
    connections: readonly McpConnection[] | undefined;
    error: { message: string } | null;
}) {
    let state: GithubConnectionState = input.error
        ? { kind: 'error', message: input.error.message }
        : { kind: 'loading' };
    if (input.connections) {
        const connection = githubConnection(input.connections);
        if (!connection) {
            state = { kind: 'not-added' };
        } else if (connection.connected) {
            state = { connection, kind: 'connected' };
        } else {
            state = { connection, kind: input.connecting ? 'connecting' : 'signed-out' };
        }
    }
    return state;
}

export function githubConnection(connections: readonly McpConnection[]) {
    return connections.find((connection) => connection.preset === 'github') ?? null;
}

export function githubConnectionId(state: GithubConnectionState) {
    return 'connection' in state ? state.connection.id : null;
}
