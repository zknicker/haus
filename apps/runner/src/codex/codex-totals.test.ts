import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import { calls, codexRig, eventsOf, inTurn, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

const nearLimit = { 'x-codex-primary-used-percent': '80' };

function breaksOff() {
    const item = { id: 'rs_1', summary: [], type: 'reasoning' };
    const events = [
        { response: { id: 'resp_1' }, type: 'response.created' },
        { item, output_index: 0, type: 'response.output_item.added' },
    ];
    return new Response(
        events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''),
        { headers: { ...nearLimit, 'content-type': 'text/event-stream' } }
    );
}

function limited() {
    return Response.json(
        { error: { message: 'limit', resets_at: 4_000_000_000, type: 'usage_limit_reached' } },
        { headers: { 'x-codex-primary-used-percent': '100' }, status: 429 }
    );
}

async function counted(rig: Awaited<ReturnType<typeof codexRig>>, sessionId?: string) {
    const session = await rig.open(sessionId);
    const turn = await session.startTurn({ prompt: 'Look.', signal: live() });
    const events = await eventsOf(turn.events);
    return {
        sessionId: await session.stop(),
        tokens: events.flatMap((event) =>
            event.type === 'step-finish' ? [event.contextTokens] : []
        ),
    };
}

test('a usage limit counts no tokens again, in the turn it cuts off or in a later one', async () => {
    const rig = await codexRig({
        answer: inTurn(() => calls('c_1', 'shell', { command: ['ls'] }, 60_000), limited, limited),
        tools: {
            shell: () =>
                Promise.resolve({ content: [{ text: 'README.md', type: 'text' }], isError: false }),
        },
    });

    const cut = await counted(rig);
    expect(cut.tokens).toEqual([60_000]);
    expect((await counted(rig, cut.sessionId)).tokens).toEqual([]);
});

test('an answer that breaks off counts no tokens again, in a session kept warm or read back from disk', async () => {
    const rig = await codexRig({
        answer: inTurn(
            () => says('msg_1', 'One.', 60_000),
            breaksOff,
            () => says('msg_2', 'Two.', 61_000),
            breaksOff,
            () => says('msg_3', 'Three.', 62_000)
        ),
    });
    const session = await rig.open();
    const ask = async () => {
        const turn = await session.startTurn({ prompt: 'Look.', signal: live() });
        return (await eventsOf(turn.events)).at(-1);
    };

    expect(await ask()).toMatchObject({ usage: { inputTokens: 60_000 } });
    expect(await ask()).toMatchObject({ usage: { inputTokens: 61_000 } });
    expect((await counted(rig, await session.stop())).tokens).toEqual([62_000]);
});
