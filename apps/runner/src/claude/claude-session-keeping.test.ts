import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { live } from '../runner-test-server.ts';
import { toolDescriptionsFor } from '../tools/tool-descriptions.ts';
import { ClaudeConnection } from './claude-connection.ts';
import { claudeQueryOptions } from './claude-launch.ts';
import { ClaudeTurn } from './claude-turn.ts';

const root = await mkdtemp(join(tmpdir(), 'haus-runner-claude-keeping-'));
const requests: string[] = [];
let asked = Promise.withResolvers<void>();
const anthropic = Bun.serve({
    async fetch(request) {
        const body = await request.text();
        if (request.method === 'POST' && !new URL(request.url).pathname.endsWith('/count_tokens')) {
            requests.push(body);
            asked.resolve();
        }
        return await new Promise<Response>(() => undefined);
    },
    hostname: '127.0.0.1',
    idleTimeout: 0,
    port: 0,
});
afterAll(async () => {
    anthropic.stop(true);
    await rm(root, { force: true, recursive: true });
});

test('a first Claude turn killed mid-answer already has a session the next turn resumes', async () => {
    const sessionId = crypto.randomUUID();
    const cut = await open(sessionId);
    expect(cut.reported).toBe(false);

    const turn = new ClaudeTurn(cut, live());
    turn.start('Rename the config file.');
    const first = await turn.events[Symbol.asyncIterator]().next();
    expect(first.value).toMatchObject({ type: 'progress' });
    expect(cut.reported).toBe(true);
    expect(cut.sessionId).toBe(sessionId);
    await asked.promise;
    cut.close();
    await cut.ended;

    asked = Promise.withResolvers<void>();
    const resumed = await open(sessionId, sessionId);
    new ClaudeTurn(resumed, live()).start('Continue.');
    await asked.promise;
    resumed.close();
    await resumed.ended;

    const continued = requests.find((body) => body.includes('Continue.'));
    expect(continued).toContain('Rename the config file.');
});

function open(sessionId: string, resume?: string) {
    return ClaudeConnection.open({
        launchKey: 'launch',
        minTokens: 0,
        options: claudeQueryOptions(
            {
                bootstrapFingerprint: 'boot',
                connectionId: 'mc_claude',
                environment: {
                    ANTHROPIC_API_KEY: 'sk-ant-api03-stand-in',
                    ANTHROPIC_BASE_URL: `http://127.0.0.1:${anthropic.port}`,
                    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
                    CLAUDE_CONFIG_DIR: join(root, 'claude'),
                    HOME: join(root, 'home'),
                    PATH: process.env.PATH,
                },
                instructions: 'You are Blippy.',
                modelId: 'claude-sonnet-4-5',
                prompt: 'haus',
                reasoningEffort: 'default',
            },
            { cwd: root, sessionId, ...(resume ? { resume } : {}) }
        ),
        sessionId,
        slot: { release: () => undefined, waitedMs: null },
        toolDescriptions: toolDescriptionsFor(undefined),
    });
}
