import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import { calls, captainPolicy, codexRig, eventsOf, inTurn, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

test('a result too long for the model keeps its end and says how much is missing', async () => {
    const lines = Array.from({ length: 9000 }, (_, index) => `row ${index} ${'x'.repeat(20)}`);
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'execute', { code: 'list()' }),
            () => says('msg_1', 'Read.')
        ),
        tools: {
            execute: () =>
                Promise.resolve({
                    content: [{ text: lines.join('\n'), type: 'text' }],
                    isError: false,
                }),
        },
    });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({ prompt: 'Read it.', signal: live() });
    await eventsOf(turn.events);

    const seen = JSON.stringify(rig.openAi.requests[1]?.input);
    expect(seen).toMatch(/Output truncated to its end: \d{4} lines, \d{6} bytes dropped/u);
    expect(seen).toContain('row 8999 ');
    expect(seen).not.toContain('row 0 ');
    expect(seen).not.toContain('tokens truncated');
});

test('an empty or quoted argument still runs the command, and the model is told each limit', async () => {
    const ran: unknown[] = [];
    const rig = await codexRig({
        answer: inTurn(
            () =>
                calls('c_1', 'shell', {
                    background: 'false',
                    command: ['ls'],
                    timeout_ms: '5000',
                    workdir: null,
                }),
            () => says('msg_1', 'Done.')
        ),
        tools: {
            shell(_id, args) {
                ran.push(args);
                return Promise.resolve({
                    content: [{ text: 'README.md', type: 'text' }],
                    isError: false,
                });
            },
        },
    });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({ prompt: 'Look.', signal: live() });
    await eventsOf(turn.events);

    expect(ran).toEqual([{ background: false, command: ['ls'], timeout_ms: 5000 }]);
    const tools = JSON.stringify(rig.openAi.requests[0]?.body.tools);
    for (const limit of ['600000', '120 characters', '32,000 characters', '100 arguments']) {
        expect(tools).toContain(`At most ${limit}.`);
    }
});
