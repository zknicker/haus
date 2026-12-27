import { afterEach, expect, test } from 'bun:test';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { drainCleanups } from '../runner-test-server.ts';
import { createMemoryRoom } from '../turn/memory-room.ts';
import {
    antigravityRig,
    ask,
    calls,
    captainPolicy,
    conversationOf,
    inTurn,
    ran,
    says,
    systemPromptOf,
    textsOf,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

test('a parked session keeps its process, and one closed by a runner restart resumes from disk', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const first = await rig.open();
    expect([first.isResume, first.isStored]).toEqual([false, false]);
    await ask(first, 'The word is heron.');
    expect(first.isStored).toBe(true);
    const sessionId = await first.detach();
    expect(rig.harness.inUse).toBe(1);

    const warm = await rig.open(sessionId);
    expect(warm.isResume).toBe(true);
    await ask(warm, 'Still there?');
    await warm.stop();
    expect(rig.harness.inUse).toBe(0);

    const cold = await rig.open(sessionId, { instructions: 'You are a renamed Task.\n' });
    expect(cold.sessionId).toBe(sessionId);
    await ask(cold, 'What was the word?');
    const last = rig.gemini.requests.at(-1);
    expect(conversationOf(last)).toContain('The word is heron.');
    expect(conversationOf(last)).toContain('Still there?');
    expect(systemPromptOf(last)).toContain('You are a renamed Task.');
    expect(systemPromptOf(last)).not.toContain('You are a Haus Task.');
});

test('a Captain has the Haus prompt alone, and a Task has Google’s own with its note after it', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const captain = await rig.open(undefined, {
        instructions: 'You are Blippy.\n',
        policy: captainPolicy,
    });
    await ask(captain, 'Hello.');
    const task = await rig.open(undefined, { agentId: 'agt_2' });
    await ask(task, 'Hello.');

    const [ofCaptain, ofTask] = rig.gemini.requests.map(systemPromptOf);
    expect(ofCaptain?.trim()).toBe('You are Blippy.');
    expect(ofTask).toMatch(/<communication_style>.*You are a Haus Task\./su);
});

test('the effort picks Google’s model, and changing it keeps the warm session', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const first = await rig.open(undefined, { reasoningEffort: 'low' });
    await ask(first, 'The word is heron.');
    const sessionId = await first.detach();
    const next = await rig.open(sessionId, { reasoningEffort: 'xhigh' });
    await ask(next, 'Which word?');

    expect(rig.harness.inUse).toBe(1);
    expect(conversationOf(rig.gemini.requests[1])).toContain('The word is heron.');
    const levels = rig.gemini.requests.map(({ body }) => JSON.stringify(body));
    expect(levels[0]).toMatch(/"thinkingLevel":"low"/iu);
    expect(levels[1]).toMatch(/"thinkingLevel":"xhigh"/iu);
});

test('a session whose files are gone is refused as missing', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const first = await rig.open();
    await ask(first, 'Hello.');
    const sessionId = await first.stop();
    await rm(join(rig.dir, 'agt_1'), { force: true, recursive: true });

    expect(rig.open(sessionId)).rejects.toMatchObject({ reason: 'missing' });
});

test('at the cap, a warm session gives up its process and a running one makes the next Task wait', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.'), maxAntigravity: 1 });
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

test('an idle process is closed when the container has no room for another', async () => {
    let free = Number.POSITIVE_INFINITY;
    const rig = await antigravityRig({
        answer: () => says('Noted.'),
        maxAntigravity: 4,
        memory: createMemoryRoom(() => free),
    });
    const idle = await rig.open();
    await ask(idle, 'The word is heron.');
    const sessionId = await idle.detach();
    free = 0;
    const second = await rig.open(undefined, { agentId: 'agt_2' });
    await ask(second, 'Hello.');
    expect(rig.harness.inUse).toBe(1);

    const woken = await rig.open(sessionId);
    await ask(woken, 'Which word?');
    expect(conversationOf(rig.gemini.requests.at(-1))).toContain('The word is heron.');
    expect(rig.harness.inUse).toBe(2);
});

test('subagents work in their Agent’s process beside it, with the Haus prompt alone and their own tools', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => delegates(),
            () => calls('bash', { command: 'find' }),
            () => says('Found it.'),
            () => says('Done.'),
            () => delegates(),
            () => says('Found it again.')
        ),
        maxAntigravity: 1,
        tools: {
            async subagent(callId, { prompt }) {
                const child = await rig.open(undefined, {
                    agentDir: join(rig.dir, 'agt_1', 'subagents', callId),
                    agentId: `agt_1:sub:${callId}`,
                    instructions: 'You are a subagent.\n',
                    parent: { agentId: 'agt_1', kind: 'task' },
                    tools: { ...rig.tools, bash: () => ran('ran by the subagent') },
                });
                const events = await ask(child, prompt);
                await child.destroy();
                return ran(events.map((event) => ('text' in event ? event.text : '')).join(''));
            },
        },
    });
    const session = await rig.open();
    const events = await ask(session, 'Delegate.');
    await ask(session, 'Delegate again.');
    await ask(session, 'And now?');

    expect(events.at(-1)?.type).toBe('turn-finish');
    expect(rig.harness.inUse).toBe(1);
    const { requests } = rig.gemini;
    const [first, child, childAfterTool, parent, second, , , last] = requests;
    expect(systemPromptOf(child).trim()).toBe('You are a subagent.');
    expect(conversationOf(child)).not.toContain('Delegate.');
    expect(conversationOf(childAfterTool)).toContain('ran by the subagent');
    expect(conversationOf(parent)).toContain('Found it.');
    expect(systemPromptOf(first)).toContain('<communication_style>');
    expect(systemPromptOf(second)).toContain('<communication_style>');
    expect(systemPromptOf(last)).toBe(systemPromptOf(second));
});

test('a subagent whose summary lost its notes gets the record of what it ran', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => delegates(),
            () => calls('bash', { command: 'find' }, 60_000),
            () => says('A long note. '.repeat(3000), 60_500),
            () => calls('bash', { command: 'look' }, 2000),
            () => says('Found it.', 2100),
            () => says('Done.')
        ),
        settings: { compactAtTokens: 50_000 },
        tools: {
            async subagent(callId, { prompt }) {
                const child = await rig.open(undefined, {
                    agentDir: join(rig.dir, 'agt_1', 'subagents', callId),
                    agentId: `agt_1:sub:${callId}`,
                    parent: { agentId: 'agt_1', kind: 'task' },
                    tools: { ...rig.tools, bash: () => ran('ok') },
                });
                await ask(child, prompt);
                await child.destroy();
                return ran('Found it.');
            },
        },
    });
    await ask(await rig.open(), 'Delegate.');
    expect(textsOf(rig.gemini.requests[4]).join('\n')).toContain('- bash {"command":"find"}\n');
});

const delegates = () => calls('subagent', { description: 'x', prompt: 'Find it.' });
