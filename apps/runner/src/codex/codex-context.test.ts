import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { RuntimeSession } from '../turn/runtime-driver.ts';
import { calls, captainPolicy, codexRig, eventsOf, responds, says } from './codex-stand-in.ts';
import { type CodexToolSpecs, codexToolSpecs } from './codex-tools.ts';

afterEach(drainCleanups);

async function ask(session: RuntimeSession, prompt: string, rules?: string) {
    const turn = await session.startTurn({
        ...(rules
            ? { context: { changes: '', current: { conversation: null, memory: null, rules } } }
            : {}),
        prompt,
        signal: live(),
    });
    const events = await eventsOf(turn.events);
    await turn.settle();
    return events;
}

test('changed instructions and changed, added and removed tools replace the old ones, before and after a compaction', async () => {
    let compacting = 0;
    let shell = 'Runs a command, first text.';
    const specs = codexToolSpecs();
    let offered: CodexToolSpecs = specs;
    const rig = await codexRig({
        answer: ({ input }) => {
            if (input.at(-1)?.type === 'compaction_trigger') {
                compacting += 1;
                return responds([
                    { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                ]);
            }
            return says('msg_1', 'Noted.', compacting === 0 ? 60_000 : 100);
        },
        settings: { compactAtTokens: 50_000 },
        toolSpecs: () =>
            offered.map((tool) => (tool.name === 'shell' ? { ...tool, description: shell } : tool)),
    });
    const first = await rig.open(undefined, {
        instructions: 'You are Blippy, version one.\n',
        policy: captainPolicy,
    });
    await ask(first, 'Hello.');
    const sessionId = await first.stop();
    const described = JSON.stringify(rig.openAi.requests[0]?.body);
    expect(described.includes('You are Blippy, version one.')).toBe(true);
    expect(described.includes('first text')).toBe(true);

    shell = 'Runs a command, second text.';
    offered = specs.map((tool) => (tool.name === 'browser' ? { ...tool, name: 'tide' } : tool));
    let changed = await rig.open(sessionId, {
        instructions: 'You are Blippy, version two.\n',
        policy: captainPolicy,
    });
    await ask(changed, 'Again.');
    await changed.stop();
    shell = 'Runs a command, third text.';
    changed = await rig.open(sessionId, {
        instructions: 'You are Blippy, version three.\n',
        policy: captainPolicy,
    });
    await ask(changed, 'And again.');

    const last = JSON.stringify(rig.openAi.requests.at(-1)?.body);
    expect(compacting).toBe(1);
    expect(last.includes('made-by-openai')).toBe(true);
    expect(last.match(/You are Blippy, version \w+/gu)).toEqual(['You are Blippy, version three']);
    expect(last.match(/Runs a command, \w+/gu)).toEqual(['Runs a command, third']);
    for (const request of [rig.openAi.requests[2], rig.openAi.requests.at(-1)]) {
        const tools = JSON.stringify(request?.body.tools);
        expect(tools).toContain('"name":"tide"');
        expect(tools).not.toContain('"name":"browser"');
    }
});

test('a carried conversation of the longest size reaches the model whole, in order and once', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const conversation = Array.from({ length: 40_000 }, (_, index) => `line ${index}é`).join('\n');
    const turn = await session.startTurn({
        context: { changes: '', current: { conversation, memory: null, rules: null } },
        prompt: 'Go on.',
        signal: live(),
    });
    await eventsOf(turn.events);
    await turn.settle();
    await ask(session, 'And now?');

    for (const { input } of rig.openAi.requests) {
        const lines = [...JSON.stringify(input).matchAll(/line (\d+)é/gu)];
        expect(lines.length).toBeGreaterThan(39_930);
        expect(
            lines.every(
                ({ 1: line }, index) => index === 0 || Number(line) > Number(lines[index - 1]?.[1])
            )
        ).toBe(true);
    }
});

test('rules stay current and single through compactions, one of them in the middle of a turn', async () => {
    let compacting = 0;
    const rig = await codexRig({
        answer: ({ input }) => {
            if (input.at(-1)?.type === 'compaction_trigger') {
                compacting += 1;
                return responds([
                    { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                ]);
            }
            return JSON.stringify(input).includes('Look it up.') && compacting === 1
                ? calls('call_1', 'shell', { command: ['look'] }, 60_000)
                : says('msg_1', 'Noted.', compacting === 0 ? 60_000 : 100);
        },
        settings: { compactAtTokens: 50_000 },
        tools: {
            shell: () =>
                Promise.resolve({ content: [{ text: 'looked', type: 'text' }], isError: false }),
        },
    });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const long = `Rule two. ${'Be brief. '.repeat(5000)}Rule end.`;
    await ask(session, 'The word is heron.', 'Rule one.');
    await ask(session, 'Look it up.', long);
    await ask(session, 'And now?', long);

    const requests = rig.openAi.requests
        .map(({ input }) => JSON.stringify(input))
        .filter((input) => !input.includes('compaction_trigger'));
    const count = (text: string) => requests.map((input) => input.split(text).length - 1);
    expect(compacting).toBe(2);
    expect(count('Rule one.')).toEqual([1, 1, 0, 0]);
    expect(count('Rule two.')).toEqual([0, 1, 1, 1]);
    expect(count('Rule end.')).toEqual([0, 1, 1, 1]);
    expect(count('The word is heron.')).toEqual([1, 1, 1, 1]);
    expect(count('truncated')).toEqual([0, 0, 0, 0]);
});

test('rules that got shorter or went away say what no longer applies', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const added = async (rules: string | null) => {
        const seen = rig.openAi.requests.at(-1)?.input.length ?? 0;
        const turn = await session.startTurn({
            context: { changes: '', current: { conversation: null, memory: null, rules } },
            prompt: 'Go on.',
            signal: live(),
        });
        await eventsOf(turn.events);
        await turn.settle();
        return JSON.stringify(rig.openAi.requests.at(-1)?.input.slice(seen));
    };

    await added(`Rule one. ${'Be brief. '.repeat(2000)}Rule end.`);
    const shorter = await added('Rule one.');
    expect(shorter).toContain('<haus-rules-01>Rule one.</haus-rules-01>');
    expect(shorter).toContain('<haus-rules-02>haus-rules ends before this part.');
    expect(await added('Rule one.')).not.toContain('haus-rules-');
    expect(await added(null)).toContain('<haus-rules-01>haus-rules ends before this part.');
});

test('half an emoji in the rules, memory or a carried conversation still gets an answer', async () => {
    const half = 'Waves 🌊'.slice(0, -1);
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({
        context: { changes: '', current: { conversation: half, memory: half, rules: half } },
        prompt: 'Go on.',
        signal: live(),
    });

    expect((await eventsOf(turn.events)).at(-1)?.type).toBe('turn-finish');
    const asked = JSON.stringify(rig.openAi.requests[0]?.input);
    expect(asked.match(/-01>Waves \ufffd</gu)).toHaveLength(3);
});

test('changed, new and gone tools are named once, and not carried through a compaction', async () => {
    let compacting = 0;
    let offered: CodexToolSpecs = codexToolSpecs();
    const rig = await codexRig({
        answer: ({ input }) => {
            if (input.at(-1)?.type === 'compaction_trigger') {
                compacting += 1;
                return responds([
                    { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                ]);
            }
            return says('msg_1', 'Noted.', JSON.stringify(input).includes('Grow.') ? 60_000 : 100);
        },
        settings: { compactAtTokens: 50_000 },
        toolSpecs: () => offered,
    });
    const news = () =>
        JSON.stringify(rig.openAi.requests.at(-1)?.input).match(/Haus updated your tools[^<]*/gu) ??
        [];
    let session = await rig.open(undefined, { policy: captainPolicy });
    await ask(session, 'Hello.', 'Rule one.');
    expect(news()).toEqual([]);

    const release = async (tools: CodexToolSpecs) => {
        offered = tools;
        session = await rig.open(await session.stop(), { policy: captainPolicy });
    };
    await release(offered);
    await ask(session, 'Same release.', 'Rule one.');
    expect(news()).toEqual([]);

    await release(
        offered.map((tool) => {
            switch (tool.name) {
                case 'shell':
                    return { ...tool, description: 'Second text.' };
                case 'browser':
                    return { ...tool, name: 'tide' };
                default:
                    return tool;
            }
        })
    );
    await ask(session, 'New release.', 'Rule one.');
    expect(news()).toHaveLength(1);
    expect(news()[0]).toContain('Changed: shell. New: tide. Gone: browser.');
    await release(
        offered.map((tool) =>
            tool.name === 'shell' ? { ...tool, description: 'Third text.' } : tool
        )
    );
    await ask(session, 'Another release.', 'Rule one.');
    expect(news()).toHaveLength(2);
    expect(news()[1]).toContain('Changed: shell. Your');

    await ask(session, 'Grow.', 'Rule one.');
    expect(news()).toHaveLength(2);
    await ask(session, 'After compaction.', 'Rule one.');
    expect(compacting).toBe(1);
    expect(news()).toEqual([]);
    expect(JSON.stringify(rig.openAi.requests.at(-1)?.input)).toContain('Rule one.');
});
