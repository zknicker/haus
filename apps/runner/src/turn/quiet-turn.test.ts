import { afterEach, expect, jest, test } from 'bun:test';
import { fauxAssistantMessage, fauxText, fauxToolCall } from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import type { RunnerModelConnection } from '@haus/api';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { fauxProviderAs } from '../pi/pi-faux-run.ts';
import { drainCleanups } from '../runner-test-server.ts';

afterEach(() => {
    jest.useRealTimers();
    return drainCleanups();
});

const hourMs = 60 * 60_000;
const xaiKey: RunnerModelConnection = {
    credential: { key: 'xai-connection-key', kind: 'api-key' },
    credentialVersion: 1,
    id: 'mc_xai',
    label: 'xAI key',
    provider: 'xai',
    serverId: 'srv_1',
    webSearch: true,
};

test('a turn that goes quiet for an hour mid-work still completes, as a Claude Code session would', async () => {
    const asked = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    faux.core.setResponses([
        fauxAssistantMessage([fauxToolCall('bash', { command: 'haus nope' }, { id: 'call_1' })], {
            stopReason: 'toolUse',
        }),
        async () => {
            asked.resolve();
            await answer.promise;
            return fauxAssistantMessage([fauxText('Done.')]);
        },
    ]);
    const runner = await connectedRunner(faux.provider);
    runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });
    jest.useFakeTimers();

    runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_1' });
    await asked.promise;
    jest.advanceTimersByTime(hourMs);
    answer.resolve();

    const turn = (await runner.server.frame('turn')) as { endedAt: string; startedAt: string };
    expect(turn).toMatchObject({ runId: 'run_1', status: 'completed' });
    expect(Date.parse(turn.endedAt) - Date.parse(turn.startedAt)).toBeGreaterThanOrEqual(hourMs);
});
