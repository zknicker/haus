import { afterEach, expect, test } from 'bun:test';
import { rm, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { RuntimeSession } from '../turn/runtime-driver.ts';
import {
    calls,
    captainPolicy,
    codexRig,
    eventsOf,
    filesUnder,
    inTurn,
    responds,
    says,
} from './codex-stand-in.ts';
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

test('a parked session keeps its process, and one closed by a runner restart resumes from disk', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const first = await rig.open();
    expect(first.isResume).toBe(false);
    expect(first.isStored).toBe(false);
    await ask(first, 'The word is heron.');
    expect(first.isStored).toBe(true);
    const sessionId = await first.detach();
    expect(rig.harness.inUse).toBe(1);

    const warm = await rig.open(sessionId);
    expect(warm.isResume).toBe(true);
    await ask(warm, 'Still there?');
    await warm.stop();
    await rig.harness.close();
    expect(rig.harness.inUse).toBe(0);

    const cold = await rig.open(sessionId);
    expect(cold.sessionId).toBe(sessionId);
    await ask(cold, 'What was the word?');
    const resumed = JSON.stringify(rig.openAi.requests.at(-1)?.input);
    expect(resumed).toContain('The word is heron.');
    expect(resumed).toContain('Still there?');
    expect(resumed).not.toContain('changed instructions');
});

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

test('a Captain has the Haus prompt alone, and a Task has Codex’s own with its note after it', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const captain = await rig.open(undefined, {
        instructions: 'You are Blippy.\n',
        policy: captainPolicy,
    });
    await ask(captain, 'Hello.');
    const task = await rig.open(undefined, { agentId: 'agt_2' });
    await ask(task, 'Hello.');

    const [ofCaptain, ofTask] = rig.openAi.requests.map(({ body }) => JSON.stringify(body));
    expect(ofCaptain?.includes('You are Blippy.')).toBe(true);
    expect(ofCaptain?.includes('You are Codex')).toBe(false);
    expect(ofTask).toMatch(/You are Codex.*You are a Haus Task\./u);
});

test('a Captain never waits for a slot, and a Task waits for one', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.'), maxCodex: 4 });
    const busy = await Promise.all(
        ['agt_1', 'agt_2'].map((agentId) => rig.open(undefined, { agentId }))
    );
    const waited: number[] = [];
    const third = rig.harness.factory(rig.launch({ agentId: 'agt_3' })).openSession({
        onSlotWait: (ms) => waited.push(ms),
        resumeFrom: undefined,
        sessionId: 's',
    });
    const captains: RuntimeSession[] = [];
    for (const agentId of ['cap_1', 'cap_2', 'cap_3']) {
        const captain = await rig.open(undefined, { agentId, policy: captainPolicy });
        await ask(captain, 'Hello.');
        captains.push(captain);
    }
    expect(rig.harness.inUse).toBe(5);
    expect(waited).toEqual([]);
    await Promise.all(captains.map((captain) => captain.detach()));

    await busy[0]?.stop();
    await (await third).stop();
    expect(waited).toHaveLength(1);
});

test('a session whose files are gone is refused as missing', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const first = await rig.open();
    await ask(first, 'Hello.');
    const sessionId = await first.stop();
    await rm(join(rig.dir, 'agt_1'), { force: true, recursive: true });

    expect(rig.open(sessionId)).rejects.toMatchObject({ reason: 'missing' });
});

test('a session whose record was cut to nothing is refused, so the Server starts a fresh one', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const first = await rig.open();
    await ask(first, 'Hello.');
    const sessionId = await first.stop();
    const [rollout] = (await filesUnder(rig.dir)).filter(({ name }) => name.includes('rollout'));
    await truncate(join(rig.dir, rollout?.name ?? ''), 0);

    expect(rig.open(sessionId)).rejects.toMatchObject({ reason: 'invalid-state' });
});

test('Stop while Codex is still signing in ends the start and frees the slot', async () => {
    const signingIn = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: () => says('msg_1', 'Noted.'),
        maxCodex: 1,
        signIn: {
            login() {
                signingIn.resolve();
                return new Promise(() => undefined);
            },
        },
    });
    const stop = new AbortController();
    const opening = rig.harness
        .factory(rig.launch())
        .openSession({ resumeFrom: undefined, sessionId: 's', signal: stop.signal });
    const refused = opening.catch((error: unknown) => error);
    await signingIn.promise;
    expect(rig.harness.inUse).toBe(1);
    stop.abort();

    expect(await refused).toBeInstanceOf(Error);
    expect(rig.harness.inUse).toBe(0);
});

test('at the cap, a warm session gives up its process and a running one makes the next Task wait', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.'), maxCodex: 1 });
    const parked = await rig.open();
    await ask(parked, 'Hello.');
    await parked.detach();

    const second = await rig.open(undefined, { agentId: 'agt_2' });
    expect(rig.harness.inUse).toBe(1);
    const waited: number[] = [];
    const third = rig.harness.factory(rig.launch({ agentId: 'agt_3' })).openSession({
        onSlotWait: (ms) => waited.push(ms),
        resumeFrom: undefined,
        sessionId: 's',
    });
    await ask(second, 'Hello.');
    expect(waited).toEqual([]);
    await second.stop();

    await (await third).stop();
    expect(waited).toHaveLength(1);
});

test('a subagent works in its Task’s process, without a slot of its own, and leaves nothing to resume', async () => {
    const texts: string[] = [];
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'subagent', { description: 'x', prompt: 'Find it.' }),
            () => says('msg_sub', 'Found it.'),
            () => says('msg_1', 'Done.')
        ),
        maxCodex: 1,
        tools: {
            async subagent(_id, { prompt }) {
                const child = await rig.open(undefined, {
                    agentId: 'agt_1:sub:c_1',
                    instructions: 'You are a subagent.\n',
                    parentAgentId: 'agt_1',
                });
                for (const event of await ask(child, prompt)) {
                    if (event.type === 'text-delta') {
                        texts.push(event.text);
                    }
                }
                await child.destroy();
                return { content: [{ text: texts.join(''), type: 'text' }], isError: false };
            },
        },
    });
    const session = await rig.open();
    const events = await ask(session, 'Delegate.');

    expect(texts).toEqual(['Found it.']);
    expect(rig.harness.inUse).toBe(1);
    const [, child, parent] = rig.openAi.requests;
    expect(JSON.stringify(child?.input)).toContain('You are a subagent.');
    expect(JSON.stringify(child?.input)).not.toContain('Delegate.');
    expect(JSON.stringify(parent?.input.at(-1))).toContain('Found it.');
    expect(events.at(-1)?.type).toBe('turn-finish');
});
