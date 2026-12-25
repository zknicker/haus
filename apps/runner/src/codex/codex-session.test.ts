import { afterEach, expect, test } from 'bun:test';
import { mkdir, rm, truncate } from 'node:fs/promises';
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
    says,
} from './codex-stand-in.ts';

afterEach(drainCleanups);

async function ask(session: RuntimeSession, prompt: string, rules?: string) {
    const turn = await session.startTurn({
        ...(rules ? { context: { changes: '', current: { memory: null, rules } } } : {}),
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
                    parent: { agentId: 'agt_1', kind: 'task' },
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

test('a Captain’s subagent gets the Haus instructions alone, and a Task’s works as Codex too', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Found it.') });
    const instructed = async (kind: 'captain' | 'task') => {
        const parent = await rig.open(
            undefined,
            kind === 'captain' ? { policy: captainPolicy } : {}
        );
        await ask(parent, 'Hello.');
        const child = await rig.open(undefined, {
            agentId: 'agt_1:sub:c_1',
            instructions: 'You are a subagent.\n',
            parent: { agentId: 'agt_1', kind },
        });
        await ask(child, 'Find it.');
        await child.destroy();
        await parent.destroy();
        return JSON.stringify(rig.openAi.requests.at(-1)?.input[0]?.content);
    };

    expect(await instructed('captain')).toContain('"text":"You are a subagent.\\n"');
    expect(await instructed('task')).toMatch(/You are Codex.*You are a subagent/su);
});

test('a process that grew too large is closed after its turn, not kept warm, and the next turn goes on', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.'), largestWarmBytes: 1 });
    const session = await rig.open(undefined, { policy: captainPolicy });
    await ask(session, 'The word is heron.');
    const sessionId = await session.detach();
    expect(rig.harness.inUse).toBe(0);

    const next = await rig.open(sessionId, { policy: captainPolicy });
    await ask(next, 'Which word?');
    expect(JSON.stringify(rig.openAi.requests.at(-1)?.input)).toContain('The word is heron.');
});

test('a turn that cannot save its account file still gives its slot back', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Noted.') });
    const session = await rig.open();
    await ask(session, 'Hello.');
    const file = join(rig.dir, 'agt_1', 'codex', 'haus-account.json');
    await rm(file);
    await mkdir(file);
    await expect(session.detach()).rejects.toThrow('EISDIR');
    await rig.harness.release('agt_1');
    expect(rig.harness.inUse).toBe(0);
});
