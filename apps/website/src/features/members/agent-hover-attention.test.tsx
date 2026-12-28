import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AgentAttentionLine, agentHoverAttention } from './agent-hover-attention.tsx';
import { testAgent } from './agent.fixture.ts';

const chatgptAgent = testAgent({ desiredModelId: 'gpt-5.1' });
const wakePause = {
    failureCount: 3,
    lastFailure: { at: '2026-11-19T11:00:00.000Z', code: null, kind: 'unknown' as const },
    nextProbeAt: null,
    pausedAt: '2026-11-19T11:00:00.000Z',
};

test('the hover card warns about a missing connection only once the list has loaded', () => {
    expect(agentHoverAttention(chatgptAgent, null, undefined)).toEqual({
        banner: null,
        line: null,
    });
    const attention = agentHoverAttention(chatgptAgent, null, {
        connections: [],
    });
    expect(attention).toEqual({
        banner: null,
        line: { issue: { kind: 'missing', providerName: 'ChatGPT' }, kind: 'connection-issue' },
    });
    expect(
        renderToStaticMarkup(<AgentAttentionLine agent={chatgptAgent} line={attention.line} />)
    ).toBe(
        '<p class="text-warning text-xs">No ChatGPT connection. Connect one in Settings → Models.</p>'
    );
});

test('on the runner a paused Agent with no connection keeps both the banner and the fix', () => {
    expect(
        agentHoverAttention({ ...chatgptAgent, wakePause }, null, {
            connections: [],
        })
    ).toEqual({
        banner: wakePause,
        line: { issue: { kind: 'missing', providerName: 'ChatGPT' }, kind: 'connection-issue' },
    });
});
