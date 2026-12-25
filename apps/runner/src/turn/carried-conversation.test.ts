import { afterEach, expect, test } from 'bun:test';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { TranscriptContext } from '@earendil-works/pi-ai';
import {
    type FauxResponseStep,
    fauxAssistantMessage,
    fauxText,
    fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux';
import { agentDir, collect, fauxHarness, launch } from '../pi/pi-faux-run.ts';
import { piSessionFile } from '../pi/pi-storage.ts';
import type { RunTools } from '../run-context.ts';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { carriedConversation, sessionBeforeMoveName } from './carried-conversation.ts';
import { type CarriedHistory, fittedHistory } from './carried-history.ts';
import { RuntimeResumeRejectedError } from './resume-rejected.ts';
import {
    type AgentSessionRecord,
    freshSession,
    sessionFileName,
    writeAgentSession,
} from './session-file.ts';

afterEach(drainCleanups);

const onPi = { generation: 3, harness: 'pi-durable', modelId: 'gpt-faux' } as const;
const onCodex = { ...onPi, harness: 'codex-app-server' } as const;
const large = 500_000;

async function piSession(input: {
    answers: FauxResponseStep[];
    contextWindow?: number;
    prompts: readonly string[];
    tools?: Partial<RunTools>;
}) {
    const { run } = await startedRun();
    const dir = await agentDir();
    const harness = fauxHarness(input.answers, input.contextWindow);
    const tools: RunTools = {
        ...run.tools,
        shell: () =>
            Promise.resolve({
                content: [{ text: 'x'.repeat(5000), type: 'text' }],
                isError: false,
            }),
        ...input.tools,
    };
    const session = await harness
        .factory(launch(dir, tools, 'gpt-faux'))
        .openSession({ resumeFrom: undefined, sessionId: 'agt_1-3' });
    for (const prompt of input.prompts) {
        const turn = await session.startTurn({ prompt, signal: live() });
        await collect(turn.events);
        await turn.settle();
    }
    const nativeSessionId = await session.stop();
    const previous: AgentSessionRecord = { ...freshSession(onPi), nativeSessionId };
    await writeAgentSession(dir, previous);
    const carry = (assigned: typeof onCodex | typeof onPi = onCodex, record = previous) =>
        carriedConversation({ agentDir: dir, assigned, previous: record });
    return { carry, dir, previous };
}

const calling = (name: string, args: { command: string[] } | { path: string }, id: string) =>
    fauxAssistantMessage([fauxToolCall(name, args, { id })], { stopReason: 'toolUse' });
const answering = (text: string) => fauxAssistantMessage([fauxText(text)]);
const textOf = (history: CarriedHistory | null, contextWindow = large) =>
    history ? fittedHistory(history, contextWindow).map((entry) => JSON.stringify(entry)) : [];
const isSummaryRequest = (context: TranscriptContext) =>
    JSON.stringify(context.messages.at(-1)).includes('context checkpoint summary');

test('a GPT session moving from Pi to Codex takes what was said and done with it, once, and leaves the way back', async () => {
    const { carry, dir, previous } = await piSession({
        answers: [
            answering('Noted, heron.'),
            calling('shell', { command: ['make'] }, 'call_1'),
            calling('view_image', { path: '/home/shot.png' }, 'call_2'),
            answering('The build passed.'),
        ],
        prompts: ['The launch word is heron.', 'Check the build.'],
        tools: {
            viewImage: () =>
                Promise.resolve({
                    content: [
                        { text: 'shot.png', type: 'text' },
                        { data: 'iVBORw0KGgo=', mimeType: 'image/png', type: 'image' },
                    ],
                    isError: false,
                }),
        },
    });

    expect(await carry()).toEqual({
        entries: [
            { kind: 'input', text: 'The launch word is heron.' },
            { kind: 'answer', text: 'Noted, heron.' },
            { kind: 'input', text: 'Check the build.' },
            {
                input: { command: ['make'] },
                kind: 'tool',
                name: 'shell',
                output: 'x'.repeat(5000),
            },
            {
                input: { path: '/home/shot.png' },
                kind: 'tool',
                name: 'view_image',
                output: 'shot.png\n[image]',
            },
            { kind: 'answer', text: 'The build passed.' },
        ],
        summary: null,
    });
    expect(JSON.parse(await readFile(join(dir, sessionBeforeMoveName), 'utf8'))).toEqual(
        JSON.parse(await readFile(join(dir, sessionFileName), 'utf8'))
    );

    expect(await carry(onPi)).toBeNull();
    expect(await carry(onCodex, { ...previous, generation: 2 })).toBeNull();
    expect(await carry(onCodex, { ...previous, harness: 'codex-app-server' })).toBeNull();
});

test('a compacted conversation over the limit keeps its summary, everything people said and the latest turns', async () => {
    let answered = 0;
    let compactions = 0;
    const answer = (context: TranscriptContext) => {
        if (isSummaryRequest(context)) {
            compactions += 1;
            return answering(`## Goal\nSummary ${compactions}: the word is heron.`);
        }
        answered += 1;
        return answered % 5 === 0
            ? answering(`Answer ${answered / 5}.`)
            : calling('shell', { command: ['echo', 'y'.repeat(3000)] }, `call_${answered}`);
    };
    const prompts = Array.from({ length: 45 }, (_, index) => `Message ${index + 1}, please.`);
    const { carry } = await piSession({
        answers: Array.from({ length: 300 }, () => answer),
        contextWindow: 100_000,
        prompts,
    });
    const history = await carry();
    const said = history?.entries.filter((entry) => entry.kind === 'input') ?? [];
    const whole = textOf(history).join('\n').length;
    const contextWindow = 30_000;
    const fitted = textOf(history, contextWindow);

    expect(compactions).toBeGreaterThan(0);
    expect(whole).toBeGreaterThan(4 * contextWindow);
    expect(fitted.join('\n').length).toBeLessThan(2 * contextWindow);
    expect(fitted[0]).toContain(`Summary ${compactions}: the word is heron.`);
    expect(fitted[1]).toContain('Haus shortened the older part of this conversation');
    expect(said.length).toBeGreaterThan(3);
    for (const entry of said) {
        expect(fitted).toContain(JSON.stringify(entry));
    }
    expect(fitted.at(-1)).toContain('Answer 45.');
    expect(fitted.at(-2)).toContain('y'.repeat(3000));
});

test('people’s own long messages are shortened before any of them is dropped, and the newest goes last', () => {
    const entries = ['oldest', 'middle', 'newest'].map((name) => ({
        kind: 'input' as const,
        text: `The ${name} words. ${'filler '.repeat(3000)}`,
    }));
    const fitted = textOf({ entries, summary: null }, 20_000);

    expect(fitted).toHaveLength(4);
    expect(fitted[1]).toContain('The oldest words.');
    expect(fitted[1]).toContain('…');
    expect(fitted[3]).toContain(entries[2]?.text ?? '');
    expect(textOf({ entries, summary: null }, 2000).join('\n')).toContain('The newest words.');
});

test('a store cut in the middle of a tool call, or of a compaction, carries all that was in it', async () => {
    const cuts = new Map<string, string>();
    let id = '';
    const cut = async (name: string, dir: string) => {
        if (cuts.has(name)) {
            return;
        }
        const to = await agentDir();
        await cp(join(dir, 'pi'), join(to, 'pi'), { recursive: true });
        cuts.set(name, to);
    };
    let dir = '';
    const answer = async (context: TranscriptContext) => {
        if (isSummaryRequest(context)) {
            await cut('compaction', dir);
            return answering('## Goal\nThe word is heron.');
        }
        return JSON.stringify(context.messages.at(-1)).includes('Deploy')
            ? calling('shell', { command: ['deploy'] }, 'call_1')
            : answering(`Noted. ${'z '.repeat(9000)}`);
    };
    const { run } = await startedRun();
    dir = await agentDir();
    const session = await fauxHarness(
        Array.from({ length: 60 }, () => answer),
        60_000
    )
        .factory(
            launch(
                dir,
                {
                    ...run.tools,
                    shell: async () => {
                        await cut('tool call', dir);
                        return { content: [{ text: 'deployed', type: 'text' }], isError: false };
                    },
                },
                'gpt-faux'
            )
        )
        .openSession({ resumeFrom: undefined, sessionId: 'agt_1-3' });
    const prompts = [
        'The word is heron.',
        'Deploy the site.',
        ...Array.from({ length: 12 }, (_, index) => `Message ${index}.`),
    ];
    for (const prompt of prompts) {
        const turn = await session.startTurn({ prompt, signal: live() });
        await collect(turn.events);
        await turn.settle();
    }
    id = await session.stop();

    const carried = async (name: string) => {
        const from = cuts.get(name) ?? '';
        const previous: AgentSessionRecord = { ...freshSession(onPi), nativeSessionId: id };
        await writeAgentSession(from, previous);
        return textOf(await carriedConversation({ agentDir: from, assigned: onCodex, previous }));
    };
    const inCall = (await carried('tool call')).join('\n');
    expect(inCall).toContain('The word is heron.');
    expect(inCall).toContain('Deploy the site.');
    expect(inCall).toContain('"command":["deploy"]');
    const inCompaction = (await carried('compaction')).join('\n');
    expect(inCompaction).toContain('The word is heron.');
    expect(inCompaction).toContain('Message 0.');
});

test('a Pi session whose files are gone or empty asks for a new session instead of forgetting in silence', async () => {
    const { carry, dir, previous } = await piSession({
        answers: [answering('Hi.')],
        prompts: ['Hello.'],
    });
    const gone = { ...previous, nativeSessionId: crypto.randomUUID() };
    await expect(carry(onCodex, gone)).rejects.toThrow(RuntimeResumeRejectedError);

    await mkdir(dirname(piSessionFile(dir, gone.nativeSessionId)), { recursive: true });
    await writeFile(piSessionFile(dir, gone.nativeSessionId), '');
    await expect(carry(onCodex, gone)).rejects.toThrow(RuntimeResumeRejectedError);
});
