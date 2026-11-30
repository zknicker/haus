import { expect, test } from 'bun:test';
import type { McpConnection } from '@haus/api';
import { githubConnectionRow, githubConnectionState } from './github-connection-state.ts';

const github: McpConnection = {
    accountLabel: 'zknicker',
    auth: 'oauth',
    connected: true,
    grants: [],
    headerNames: [],
    icon: null,
    id: 'mcp_github',
    name: 'GitHub',
    preset: 'github',
    serverId: 'srv_github',
    status: 'online',
    summary: null,
    tools: [],
    url: 'https://api.githubcopilot.com/mcp/',
};
const other: McpConnection = { ...github, id: 'mcp_x', name: 'X', preset: 'x' };

function state(input: Partial<Parameters<typeof githubConnectionState>[0]>) {
    return githubConnectionState({
        connecting: false,
        connections: undefined,
        error: null,
        ...input,
    });
}

test('blank while the connections load, and an error when they fail', () => {
    expect(state({})).toEqual({ kind: 'loading' });
    expect(state({ error: { message: 'Down' } })).toEqual({ kind: 'error', message: 'Down' });
});

test('no GitHub connection is not added; other connections do not count', () => {
    expect(state({ connections: [] })).toEqual({ kind: 'not-added' });
    expect(state({ connections: [other] })).toEqual({ kind: 'not-added' });
});

test('a GitHub connection is connected, signed out, or connecting while a sign-in runs', () => {
    expect(state({ connections: [other, github] })).toEqual({
        connection: github,
        kind: 'connected',
    });
    const signedOut = { ...github, connected: false };
    expect(state({ connections: [signedOut] })).toEqual({
        connection: signedOut,
        kind: 'signed-out',
    });
    expect(state({ connecting: true, connections: [signedOut] })).toEqual({
        connection: signedOut,
        kind: 'connecting',
    });
    expect(state({ connecting: true, connections: [github] }).kind).toBe('connected');
});

test('the connection row names the account with its status', () => {
    const signedOut = { ...github, connected: false };
    expect(githubConnectionRow({ connection: github, kind: 'connected' })).toEqual({
        status: 'Connected',
        title: 'zknicker',
    });
    expect(githubConnectionRow({ connection: signedOut, kind: 'signed-out' })).toEqual({
        status: 'Signed out',
        title: 'zknicker',
    });
    expect(
        githubConnectionRow({
            connection: { ...signedOut, accountLabel: null },
            kind: 'signed-out',
        })
    ).toEqual({ status: 'Signed out', title: 'GitHub' });
    expect(githubConnectionRow({ kind: 'not-added' })).toEqual({
        status: 'Not connected',
        title: 'GitHub',
    });
});
