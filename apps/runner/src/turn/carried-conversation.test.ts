import { afterEach, expect, test } from 'bun:test';
import {
    type FauxResponseStep,
    fauxAssistantMessage,
    fauxText,
    fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux';
import { agentDir, collect, fauxHarness, launch } from '../pi/pi-faux-run.ts';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { carriedConversation } from './carried-conversation.ts';
import { type AgentSessionRecord, freshSession } from './session-file.ts';

afterEach(drainCleanups);

const onPi = { generation: 3, harness: 'pi-durable', modelId: 'gpt-faux' } as const;
const onCodex = { ...onPi, harness: 'codex-app-server' } as const;

async function piSession(prompts: readonly string[], answers: FauxResponseStep[]) {
    const { run } = await startedRun();
    const dir = await agentDir();
    const harness = fauxHarness(answers);
    const session = await harness
        .factory(
            launch(
                dir,
                {
                    ...run.tools,
                    shell: () =>
                        Promise.resolve({
                            content: [{ text: 'x'.repeat(5000), type: 'text' }],
                            isError: false,
                        }),
                },
                'gpt-faux'
            )
        )
        .openSession({ resumeFrom: undefined, sessionId: 'agt_1-3' });
    for (const prompt of prompts) {
        const turn = await session.startTurn({ prompt, signal: live() });
        await collect(turn.events);
        await turn.settle();
    }
    const nativeSessionId = await session.stop();
    const previous: AgentSessionRecord = { ...freshSession(onPi), nativeSessionId };
    const logs: string[] = [];
    const carry = (assigned: typeof onCodex | typeof onPi, record = previous) =>
        carriedConversation({
            agentDir: dir,
            assigned,
            log: (line) => logs.push(line),
            previous: record,
        });
    return { carry, logs, previous };
}

test('a GPT session moving from Pi to Codex takes what was said and done with it, once', async () => {
    const { carry, previous } = await piSession(
        ['The launch word is heron.', 'Check the build.'],
        [
            fauxAssistantMessage([fauxText('Noted, heron.')]),
            fauxAssistantMessage([fauxToolCall('shell', { command: ['make'] }, { id: 'call_1' })], {
                stopReason: 'toolUse',
            }),
            fauxAssistantMessage([fauxText('The build passed.')]),
        ]
    );

    const carried = await carry(onCodex);
    expect(carried).toStartWith('Haus moved you to a new runtime.');
    expect(carried?.split('\n').filter((line) => line.startsWith('['))).toEqual([
        '[Input] The launch word is heron.',
        '[You wrote] Noted, heron.',
        '[Input] Check the build.',
        '[You called shell] {"command":["make"]}',
        `[shell returned] ${'x'.repeat(2000)}…`,
        '[You wrote] The build passed.',
    ]);

    expect(await carry(onPi)).toBeNull();
    expect(await carry(onCodex, { ...previous, generation: 2 })).toBeNull();
    expect(await carry(onCodex, { ...previous, harness: 'codex-app-server' })).toBeNull();
});

test('a very long Pi conversation carries its latest part', async () => {
    const { carry } = await piSession(
        ['The oldest words.', 'filler '.repeat(40_000), 'The newest words.'],
        [1, 2, 3].map((turn) => fauxAssistantMessage([fauxText(`Answer ${turn}.`)]))
    );
    const carried = (await carry(onCodex)) ?? '';

    expect(carried.length).toBeLessThan(162_000);
    expect(carried.includes('[Earlier messages left out]')).toBe(true);
    expect(carried.includes('The newest words.')).toBe(true);
    expect(carried.includes('The oldest words.')).toBe(false);
});

test('a Pi session whose files are gone starts fresh and says so in the log', async () => {
    const { carry, logs, previous } = await piSession(
        ['Hello.'],
        [fauxAssistantMessage([fauxText('Hi.')])]
    );
    expect(await carry(onCodex, { ...previous, nativeSessionId: crypto.randomUUID() })).toBeNull();
    expect(logs).toHaveLength(1);
});
