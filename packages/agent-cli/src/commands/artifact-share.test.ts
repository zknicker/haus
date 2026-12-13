import { expect, test } from 'bun:test';
import type { ArtifactPublicLinkResult } from '@haus/api';
import { runAgentCliProcess, withAgentServer } from '../agent-cli.test-support.ts';

const url = 'https://haus.test/f/abcdefghijklmnopqrstuvwxyz012345';

async function share(argv: string[], link: ArtifactPublicLinkResult['link']) {
    return await withAgentServer(
        () => Response.json({ artifact_id: 'art_abcdef1', link }),
        async (env, requests) => {
            const result = await runAgentCliProcess(['drive', 'share', ...argv], env);
            expect(result.exitCode).toBe(0);
            return { requests, stdout: result.stdout };
        }
    );
}

test('share posts the public-link route for an id and prints the url', async () => {
    const { requests, stdout } = await share(['art_abcdef1'], {
        can_disable: true,
        created_at: '2026-10-15T00:00:00.000Z',
        creator: { type: 'agent', agent_id: 'agt_1' },
        url,
    });
    expect(requests).toEqual([
        { body: '', method: 'POST', path: '/api/agent/artifacts/art_abcdef1/public-link' },
    ]);
    expect(JSON.parse(stdout)).toEqual({
        artifact_id: 'art_abcdef1',
        url,
    });
});

test('share --disable posts the disable route', async () => {
    const { requests, stdout } = await share(
        ['https://haus.test/s/demo/artifacts/art_abcdef1', '--disable'],
        null
    );
    expect(requests.map((request) => request.path)).toEqual([
        '/api/agent/artifacts/art_abcdef1/public-link/disable',
    ]);
    expect(JSON.parse(stdout)).toEqual({
        artifact_id: 'art_abcdef1',
        disabled: true,
    });
});
