import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Options, query } from '@anthropic-ai/claude-agent-sdk';
import { claudeQueryOptions } from './claude-launch.ts';

const root = await mkdtemp(join(tmpdir(), 'haus-runner-claude-resume-'));
const requests: string[] = [];
const anthropic = Bun.serve({
    async fetch(request) {
        if (request.method !== 'POST') {
            return new Response('not here', { status: 404 });
        }
        const body = await request.text();
        if (new URL(request.url).pathname.endsWith('/count_tokens')) {
            return Response.json({ input_tokens: 10 });
        }
        requests.push(body);
        return answerStream('Noted.');
    },
    hostname: '127.0.0.1',
    port: 0,
});
afterAll(async () => {
    anthropic.stop(true);
    await rm(root, { force: true, recursive: true });
});

test('a resumed Claude session sends the relaunch prompt alone, with the earlier turn kept', async () => {
    const sessionId = crypto.randomUUID();
    await turn('First.', launchOptions('You are Blippy, version one.', { sessionId }));
    await turn(
        'Second.',
        launchOptions('You are Blippy, version two.', { resume: sessionId, sessionId })
    );

    const resumed = requestCarrying('Second.');
    expect(resumed).toContain('You are Blippy, version two.');
    expect(resumed).not.toContain('version one');
    expect(resumed).toContain('First.');
});

test('Claude Code keeps a recorded prompt on resume, and a Haus relaunch replaces it', async () => {
    const sessionId = crypto.randomUUID();
    const recorded = launchOptions('You are Blippy, version one.', { sessionId });
    await turn('Third.', { ...recorded, systemPrompt: 'You are Blippy, version one.' });
    await turn('Fourth.', {
        ...launchOptions('You are Blippy, version one.', { resume: sessionId, sessionId }),
        systemPrompt: 'You are Blippy, version two.',
    });
    await turn(
        'Fifth.',
        launchOptions('You are Blippy, version two.', { resume: sessionId, sessionId })
    );

    expect(requestCarrying('Fourth.')).toContain('version one');
    expect(requestCarrying('Fourth.')).not.toContain('version two');
    expect(requestCarrying('Fifth.')).toContain('You are Blippy, version two.');
    expect(requestCarrying('Fifth.')).not.toContain('version one');
    expect(requestCarrying('Fifth.')).toContain('Third.');
});

function launchOptions(instructions: string, session: { resume?: string; sessionId: string }) {
    return claudeQueryOptions(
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
            instructions,
            modelId: 'claude-sonnet-4-5',
            reasoningEffort: 'default',
        },
        { cwd: root, ...session }
    );
}

async function turn(prompt: string, options: Options) {
    for await (const message of query({ options, prompt })) {
        if (message.type === 'result' && message.is_error) {
            throw new Error(`Claude Code failed the turn: ${JSON.stringify(message)}`);
        }
    }
}

function requestCarrying(prompt: string) {
    const first = requests.find((body) => body.includes(prompt));
    if (first === undefined) {
        throw new Error(`No request carried ${prompt}`);
    }
    return first;
}

function answerStream(text: string) {
    const message = {
        content: [],
        id: `msg_${crypto.randomUUID()}`,
        model: 'claude-sonnet-4-5',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
        usage: { input_tokens: 10, output_tokens: 2 },
    };
    const events = [
        { message, type: 'message_start' },
        { content_block: { text: '', type: 'text' }, index: 0, type: 'content_block_start' },
        { delta: { text, type: 'text_delta' }, index: 0, type: 'content_block_delta' },
        { index: 0, type: 'content_block_stop' },
        {
            delta: { stop_reason: 'end_turn', stop_sequence: null },
            type: 'message_delta',
            usage: { output_tokens: 2 },
        },
        { type: 'message_stop' },
    ];
    const body = events
        .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
        .join('');
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}
