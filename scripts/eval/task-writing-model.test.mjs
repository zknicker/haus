import { afterEach, expect, test } from 'bun:test';
import { completeWithCodex } from './task-writing-model.mjs';
import { taskWritingContext, teamRule } from './task-writing.fixture.mjs';
import { writingCard } from './task-writing.mjs';

const servers = [];
afterEach(() => Promise.all(servers.splice(0).map((server) => server.stop(true))));

const credential = { access: 'access-1', accountId: 'acct_1' };

function standIn(events) {
    const requests = [];
    const server = Bun.serve({
        async fetch(request) {
            requests.push({ body: await request.json(), headers: request.headers });
            return new Response(
                events
                    .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
                    .join(''),
                { headers: { 'content-type': 'text/event-stream' } }
            );
        },
        hostname: '127.0.0.1',
        port: 0,
    });
    servers.push(server);
    return { requests, url: `http://127.0.0.1:${server.port}/` };
}

test('a writing context reaches the model whole, and its shell call comes back as a readable card', async () => {
    const { context, run } = taskWritingContext('morning', teamRule);
    const script = `haus task start --title '📦 Check shipments' --target '#joy-haus' <<'NOTE'\nFind late orders.\n\nRun ${run}.\nNOTE`;
    const { requests, url } = standIn([
        { item: { summary: [], type: 'reasoning' }, type: 'response.output_item.done' },
        {
            item: {
                arguments: JSON.stringify({ command: ['bash', '-lc', script] }),
                call_id: 'call_1',
                name: 'shell',
                type: 'function_call',
            },
            type: 'response.output_item.done',
        },
        { response: { id: 'resp_1' }, type: 'response.completed' },
    ]);

    const content = await completeWithCodex({ context, credential, model: 'gpt-6.1-sol', url });

    expect(writingCard(content, run)).toMatchObject({
        checks: { channel: true, run: true },
        review: 'inspect',
        title: '📦 Check shipments',
    });
    const [{ body, headers }] = requests;
    expect(headers.get('authorization')).toBe('Bearer access-1');
    expect(headers.get('chatgpt-account-id')).toBe('acct_1');
    expect(body.input).toHaveLength(context.messages.length + 1);
    expect(body.input[0]).toMatchObject({
        content: [{ text: context.systemPrompt }],
        role: 'developer',
    });
    const asked = body.input.filter(({ type }) => type === 'function_call');
    const answered = body.input.filter(({ type }) => type === 'function_call_output');
    expect(answered.map((item) => item.call_id)).toEqual(asked.map((item) => item.call_id));
    expect(body.tools).toMatchObject([{ name: 'shell', type: 'function' }]);
});

test('a response the model never finished fails the sample', async () => {
    const context = { messages: [], systemPrompt: 'Write.', tools: [] };
    const failed = standIn([
        { response: { error: { message: 'Out of quota' } }, type: 'response.failed' },
    ]);
    const cut = standIn([]);

    await expect(
        completeWithCodex({ context, credential, model: 'gpt-6.1-sol', url: failed.url })
    ).rejects.toThrow('Out of quota');
    await expect(
        completeWithCodex({ context, credential, model: 'gpt-6.1-sol', url: cut.url })
    ).rejects.toThrow('Codex did not finish its response.');
});
