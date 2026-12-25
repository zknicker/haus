import { afterEach, expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
    type FauxResponseStep,
    fauxAssistantMessage,
    fauxText,
    fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux';
import { agentDir, collect, fauxHarness, launch } from '../pi/pi-faux-run.ts';
import { piSessionFile } from '../pi/pi-storage.ts';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { carriedConversation } from './carried-conversation.ts';
import { RuntimeResumeRejectedError } from './resume-rejected.ts';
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
    const carry = (assigned: typeof onCodex | typeof onPi, record = previous) =>
        carriedConversation({
            agentDir: dir,
            assigned,
            previous: record,
        });
    return { carry, dir, previous };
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
        `[shell returned] ${'x'.repeat(5000)}`,
        '[You wrote] The build passed.',
    ]);

    expect(await carry(onPi)).toBeNull();
    expect(await carry(onCodex, { ...previous, generation: 2 })).toBeNull();
    expect(await carry(onCodex, { ...previous, harness: 'codex-app-server' })).toBeNull();
});

test('a very long Pi conversation cuts old tool results before anything people said', async () => {
    const { carry } = await piSession(
        ['The oldest words.', 'filler '.repeat(71_000), 'The newest words.'],
        [
            fauxAssistantMessage([fauxToolCall('shell', { command: ['make'] }, { id: 'call_1' })], {
                stopReason: 'toolUse',
            }),
            ...[1, 2, 3].map((turn) => fauxAssistantMessage([fauxText(`Answer ${turn}.`)])),
        ]
    );
    const carried = (await carry(onCodex)) ?? '';

    expect(carried).toContain('The oldest words.');
    expect(carried).toContain(`[shell returned] ${'x'.repeat(1983)}…`);
    expect(carried).toContain('The newest words.');
    expect(carried).not.toContain('[Earlier messages left out]');
});

test('a Pi conversation too long even so carries its latest part and says the rest is gone', async () => {
    const { carry } = await piSession(
        ['The oldest words.', 'filler '.repeat(80_000), 'The newest words.'],
        [1, 2, 3].map((turn) => fauxAssistantMessage([fauxText(`Answer ${turn}.`)]))
    );
    const carried = (await carry(onCodex)) ?? '';

    expect(carried.length).toBeLessThan(502_000);
    expect(carried).toContain('[Earlier messages left out]');
    expect(carried).toContain('The newest words.');
    expect(carried).not.toContain('The oldest words.');
});

test('a Pi session whose files are gone or empty asks for a new session instead of forgetting in silence', async () => {
    const { carry, dir, previous } = await piSession(
        ['Hello.'],
        [fauxAssistantMessage([fauxText('Hi.')])]
    );
    const gone = { ...previous, nativeSessionId: crypto.randomUUID() };
    await expect(carry(onCodex, gone)).rejects.toThrow(RuntimeResumeRejectedError);

    await mkdir(dirname(piSessionFile(dir, gone.nativeSessionId)), { recursive: true });
    await writeFile(piSessionFile(dir, gone.nativeSessionId), '');
    await expect(carry(onCodex, gone)).rejects.toThrow(RuntimeResumeRejectedError);
});
