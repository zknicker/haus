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

export function githubConnectionRow(state: Exclude<GithubConnectionState, { kind: 'loading' }>) {
    switch (state.kind) {
        case 'error':
            return { status: state.message, title: 'GitHub' };
        case 'not-added':
            return { status: 'Not connected', title: 'GitHub' };
        case 'signed-out':
            return { status: 'Signed out', title: state.connection.accountLabel ?? 'GitHub' };
        case 'connecting':
            return {
                status: 'Finish signing in on GitHub',
                title: state.connection.accountLabel ?? 'GitHub',
            };
        case 'connected':
            return { status: 'Connected', title: state.connection.accountLabel ?? 'GitHub' };
    }
}

export function githubConnection(connections: readonly McpConnection[]) {
    return connections.find((connection) => connection.preset === 'github') ?? null;
}
