import { afterEach, expect, test } from 'bun:test';
import { composeInboxNotice } from '@haus/agent-prompt';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { RuntimeSession } from '../turn/runtime-driver.ts';
import {
    antigravityRig,
    ask,
    calls,
    eventsOf,
    inTurn,
    ran,
    says,
    textsOf,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const steer = 'Also check the zebra shelf.';
const settings = { compactAtTokens: 50_000 };
const tools = { bash: () => ran('ok') };

function notice(id: string) {
    const text = composeInboxNotice([
        {
            chatId: 'cht_1',
            content: 'hi',
            createdAt: '2026-12-27T10:00:00Z',
            id,
            senderHandle: 'zach',
            senderType: 'human',
            sequence: 1,
            target: 'captain:forge',
        },
    ]);
    return text ?? '';
}

function steered() {
    const session = Promise.withResolvers<RuntimeSession>();
    const send = async (text = steer) => (await session.promise).steer?.(text);
    return {
        send,
        async turn(opened: RuntimeSession, prompt: string) {
            session.resolve(opened);
            const turn = await opened.startTurn({ prompt, signal: live() });
            const events = await eventsOf(turn.events);
            await turn.settle();
            return events;
        },
    };
}

for (const during of ['the compaction', 'the next step']) {
    for (const next of ['ends in text', 'calls a tool']) {
        test(`a message sent during ${during} reaches Gemini once when the step ${next}`, async () => {
            const { send, turn } = steered();
            const rig = await antigravityRig({
                answer: inTurn(
                    () => calls('bash', { command: 'read' }, 60_000),
                    async () => {
                        await (during === 'the compaction' && send());
                        return says('SUMMARY', 60_500);
                    },
                    async () => {
                        await (during === 'the next step' && send());
                        return next === 'ends in text'
                            ? says('First answer.', 2000)
                            : calls('bash', { command: 'two' }, 2000);
                    },
                    () => says('Zebra answered.', 2100)
                ),
                settings,
                tools,
            });
            const events = await turn(await rig.open(), 'Read a lot.');
            const last = textsOf(rig.gemini.requests.at(-1)).join('\n');
            expect(last.split(steer)).toHaveLength(2);
            expect(last).not.toContain('<haus-');
            expect(rig.gemini.requests).toHaveLength(4);
            expect(events.at(-1)?.type).toBe('turn-finish');
        });
    }
}

for (const during of ['the compaction', 'the next step']) {
    test(`a second notice for one chat, sent during ${during}, reaches Gemini once`, async () => {
        const [first, second] = [notice('msg_aaaaaaaa1'), notice('msg_bbbbbbbb1')];
        const { send, turn } = steered();
        const rig = await antigravityRig({
            answer: inTurn(
                async () => {
                    await send(first);
                    return calls('bash', { command: 'read' });
                },
                () => calls('bash', { command: 'more' }, 60_000),
                async () => {
                    await (during === 'the compaction' && send(second));
                    return says('SUMMARY', 60_500);
                },
                async () => {
                    await (during === 'the next step' && send(second));
                    return calls('bash', { command: 'two' }, 2000);
                },
                () => says('Done.', 2100)
            ),
            settings,
            tools,
        });
        await turn(await rig.open(), 'Read a lot.');
        const last = textsOf(rig.gemini.requests.at(-1)).join('\n');
        expect(second.slice(0, 100)).toBe(first.slice(0, 100));
        expect(last.split('latest msg=bbbbbbbb')).toHaveLength(2);
        expect(last).not.toContain('<haus-');
    });
}

test('a message sent before the compaction comes back when the summary cut it', async () => {
    const { send, turn } = steered();
    const long = `${'Shelf notes. '.repeat(1000)}Then count the owls.`;
    const rig = await antigravityRig({
        answer: inTurn(
            async () => {
                await send(long);
                return calls('bash', { command: 'read' }, 60_000);
            },
            () => says('SUMMARY', 60_500),
            () => calls('bash', { command: 'two' }, 2000),
            () => says('Done.', 2100)
        ),
        settings,
        tools,
    });
    await turn(await rig.open(), 'Read a lot.');
    expect(textsOf(rig.gemini.requests[2]).join('\n').includes('count the owls')).toBe(false);
    expect(textsOf(rig.gemini.requests[3]).join('\n').includes(long)).toBe(true);
});

test('the request a turn began with comes back however much was sent after it', async () => {
    const { send, turn } = steered();
    const request = `${'Row of notes. '.repeat(4300)}LAST INSTRUCTION`;
    const rig = await antigravityRig({
        answer: inTurn(
            async () => {
                await send('z '.repeat(3000));
                return calls('bash', { command: 'read' });
            },
            () => calls('bash', { command: 'more' }, 60_000),
            () => says('SUMMARY', 60_500),
            () => calls('bash', { command: 'two' }, 2000),
            () => says('Finished.', 2100)
        ),
        settings,
        tools,
    });
    await turn(await rig.open(), request);
    const holds = rig.gemini.requests.map((sent) =>
        textsOf(sent).some((text) => text.includes('LAST INSTRUCTION'))
    );
    expect(holds).toEqual([true, true, true, false, true]);
});

for (const [where, prompt, answer] of [
    ['a message', 'What do <CONTEXT_SUMMARY> and </CONTEXT_SUMMARY> mean?', 'They wrap it.'],
    ['the answer', 'Where does it start?', 'At <CONTEXT_SUMMARY>, up to </CONTEXT_SUMMARY>.'],
] as const) {
    test(`the summary's own tags in ${where} do not hide what it kept`, async () => {
        const rig = await antigravityRig({
            answer: inTurn(
                () => calls('bash', { command: 'read' }, 60_000),
                () => says('SUMMARY', 60_500),
                () => says(answer, 2000)
            ),
            settings,
            tools,
        });
        await ask(await rig.open(), prompt);
        expect(rig.gemini.requests).toHaveLength(3);
    });
}
