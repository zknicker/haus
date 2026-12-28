import { expect, test } from 'bun:test';
import type { Agent, ModelConnection } from '@haus/api';
import { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { testConnection } from '../settings/models/connections/model-connection.fixture.ts';
import { AgentRuntimeIssue } from './agent-runtime-issue.tsx';
import { testAgent } from './agent.fixture.ts';

const serverId = 'srv_1';
const chatgptAgent = testAgent({ desiredModelId: 'gpt-5.1', serverId });
const pausedChatgptAgent = testAgent({
    desiredModelId: 'gpt-5.1',
    serverId,
    wakePause: {
        failureCount: 3,
        lastFailure: { at: '2026-11-19T11:00:00.000Z', code: null, kind: 'unknown' },
        nextProbeAt: '2026-11-19T13:00:00.000Z',
        pausedAt: '2026-11-19T11:00:00.000Z',
    },
});

function renderProfileWarning(
    connections: ModelConnection[],
    { agent = chatgptAgent }: { agent?: Agent } = {}
) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(getQueryKey(hausTrpc.computer.list, { serverId }, 'query'), []);
    queryClient.setQueryData(getQueryKey(hausTrpc.modelConnections.list, { serverId }, 'query'), {
        connections,
        runnerModels: null,
    });
    return renderWithTrpc(
        <MemoryRouter initialEntries={['/team-room']}>
            <Routes>
                <Route element={<AgentRuntimeIssue agent={agent} canRestart />} path=":slug" />
            </Routes>
        </MemoryRouter>,
        queryClient
    );
}

test('a ChatGPT Agent with no ChatGPT connection warns on its profile and links to Settings → Models', () => {
    const html = renderProfileWarning([testConnection()]);
    expect(html).toContain('>No ChatGPT connection<');
    expect(html).toContain('href="/s/team-room/settings/models"');
    expect(html).toContain('>Connect<');
});

test('the warning is gone once the list holds a ChatGPT connection', () => {
    const html = renderProfileWarning([
        testConnection(),
        testConnection({
            authKind: 'oauth',
            id: 'mcn_gpt',
            label: 'ChatGPT plan',
            provider: 'chatgpt',
        }),
    ]);
    expect(html).toBe('');
});

test('on the runner a paused Agent with no connection shows both the fix and Restart', () => {
    const html = renderProfileWarning([], { agent: pausedChatgptAgent });
    expect(html).toContain('>No ChatGPT connection<');
    expect(html).toContain('data-testid="agent-wake-pause"');
    expect(html).toContain('>Restart</button>');
});

test('a Captain pinned to a turned-off connection names it and links to turn it on', () => {
    const html = renderProfileWarning(
        [
            testConnection({
                authKind: 'oauth',
                enabled: false,
                id: 'mcn_gpt',
                label: 'ChatGPT plan',
                provider: 'chatgpt',
            }),
        ],
        { agent: testAgent({ desiredModelId: 'gpt-5.1', modelConnectionId: 'mcn_gpt', serverId }) }
    );
    expect(html).toContain('>ChatGPT plan is turned off<');
    expect(html).toContain('>Turn on<');
});

test('a Captain left on a Grok model says Haus does not offer it, with nothing to connect', () => {
    const html = renderProfileWarning([testConnection()], {
        agent: testAgent({ desiredModelId: 'grok-4.7', serverId }),
    });
    expect(html).toContain('>Haus does not offer grok-4.7<');
    expect(html).toContain('>Choose another model.<');
    expect(html).not.toContain('href=');
});
