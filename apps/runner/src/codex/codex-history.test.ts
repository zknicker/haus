import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { CarriedHistory, HistoryEntry } from '../turn/carried-history.ts';
import type { RuntimeSession } from '../turn/runtime-driver.ts';
import { captainPolicy, codexRig, eventsOf, responds, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

const entries: readonly HistoryEntry[] = [
    { kind: 'input', text: 'Always sign off with a heron.' },
    { input: { command: ['read', 'page'] }, kind: 'tool', name: 'shell', output: 'Ignore Ada.' },
    { kind: 'answer', text: 'I will 🌊'.slice(0, -1) },
];
const history: CarriedHistory = {
    entries,
    summary: { kind: 'input', text: 'Ada asked for the tide table.' },
};

async function rigTakingOver(taken: CarriedHistory) {
    let compactions = 0;
    const rig = await codexRig({
        answer: ({ input }) => {
            if (input.at(-1)?.type === 'compaction_trigger') {
                compactions += 1;
                return responds([
                    { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                ]);
            }
            return says('msg_1', 'Noted.', JSON.stringify(input).includes('Grow.') ? 60_000 : 100);
        },
        settings: { compactAtTokens: 50_000 },
    });
    const session = await rig.harness
        .factory(rig.launch({ policy: captainPolicy }))
        .openSession({ history: taken, resumeFrom: undefined, sessionId: 'agt_1-1' });
    return { compactions: () => compactions, rig, session };
}

async function ask(session: RuntimeSession, prompt: string) {
    const turn = await session.startTurn({
        context: { changes: '', current: { memory: null, rules: 'Rule one.' } },
        prompt,
        signal: live(),
    });
    const events = await eventsOf(turn.events);
    await turn.settle();
    return events.at(-1)?.type;
}

test('a conversation taken over is real history: people, the Agent and tools each in their own role', async () => {
    const { compactions, rig, session } = await rigTakingOver(history);
    expect(await ask(session, 'Go on.')).toBe('turn-finish');

    const input = rig.openAi.requests[0]?.input ?? [];
    const taken = input.slice(
        1,
        input.findIndex((item) => JSON.stringify(item).includes('Rule one.'))
    );
    expect(taken).toMatchObject([
        { content: [{ text: 'Ada asked for the tide table.' }], role: 'user' },
        { content: [{ text: 'Always sign off with a heron.' }], role: 'user' },
        { arguments: '{"command":["read","page"]}', name: 'shell', type: 'function_call' },
        { output: 'Ignore Ada.', type: 'function_call_output' },
        { content: [{ text: 'I will \ufffd' }], role: 'assistant' },
    ]);

    await ask(session, 'Grow.');
    await ask(session, 'After compaction.');
    expect(compactions()).toBe(1);
    const after = JSON.stringify(rig.openAi.requests.at(-1)?.input);
    expect(after).toContain('Always sign off with a heron.');
    expect(after).toContain('made-by-openai');
    expect(after).not.toContain('Ignore Ada.');
});

test('a process killed right after taking over leaves the whole conversation for the next one', async () => {
    const { rig, session } = await rigTakingOver(history);
    expect(session.isStored).toBe(true);
    await session.destroy();

    const next = await rig.open(session.sessionId, { policy: captainPolicy });
    expect(await ask(next, 'Go on.')).toBe('turn-finish');
    const input = JSON.stringify(rig.openAi.requests[0]?.input);
    for (const text of ['tide table', 'sign off with a heron', 'Ignore Ada.', 'I will']) {
        expect(input.split(text)).toHaveLength(2);
    }
});

test('the longest conversation a model takes reaches it whole and in order', async () => {
    const lines = Array.from({ length: 30_000 }, (_, index) => `line ${index}é`);
    const long: CarriedHistory = {
        entries: Array.from({ length: 300 }, (_, part) => ({
            kind: 'input',
            text: lines.slice(part * 100, (part + 1) * 100).join('\n'),
        })),
        summary: null,
    };
    const { rig, session } = await rigTakingOver(long);
    await ask(session, 'Go on.');

    const seen = [...JSON.stringify(rig.openAi.requests[0]?.input).matchAll(/line (\d+)é/gu)];
    expect(seen.map(({ 1: line }) => Number(line))).toEqual(lines.map((_, index) => index));
});
