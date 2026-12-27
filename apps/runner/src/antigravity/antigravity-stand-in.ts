import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunnerModelConnection } from '@haus/api';
import { captainPolicy, taskPolicy } from '../codex/codex-stand-in.ts';
import type { IdleCompactionHooks } from '../idle-compaction/idle-compaction-scheduler.ts';
import type { RunTools } from '../run-context.ts';
import { cleanups, live, startedRun } from '../runner-test-server.ts';
import { createMemoryRoom, type MemoryRoom } from '../turn/memory-room.ts';
import type { RuntimeLaunch, RuntimeSession, TurnRequest } from '../turn/runtime-driver.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { antigravityAccount } from './antigravity-account.ts';
import { createAntigravityHarness } from './antigravity-driver.ts';
import type { AntigravitySettings } from './antigravity-home.ts';
import { AntigravityLoginUse } from './antigravity-login-use.ts';
import type { AntigravityAccount } from './antigravity-process.ts';
import type { AntigravityThread } from './antigravity-thread.ts';

export { captainPolicy, taskPolicy };

export interface GeminiPart {
    readonly functionCall?: { readonly args: object; readonly name: string };
    readonly text?: string;
    readonly thought?: boolean;
}

export interface GeminiRequest {
    readonly body: {
        readonly contents: readonly { parts: readonly GeminiPart[]; role: string }[];
        readonly systemInstruction?: { parts: readonly { text: string }[] };
        readonly tools?: readonly { functionDeclarations?: readonly { name: string }[] }[];
    };
    readonly path: string;
}

type Answer = (request: GeminiRequest) => Promise<Response> | Response;

const titleModel = 'gemini-3.1-flash-lite';

export function geminiStandIn(answer: Answer) {
    const requests: GeminiRequest[] = [];
    const server = Bun.serve({
        async fetch(request) {
            const path = new URL(request.url).pathname;
            const body = (await request.json()) as GeminiRequest['body'];
            if (path.includes(titleModel)) {
                return path.endsWith(':generateContent')
                    ? Response.json(candidate([{ text: 'Haus ships on Tuesdays.' }]))
                    : says('A');
            }
            const seen: GeminiRequest = { body, path };
            requests.push(seen);
            return await answer(seen);
        },
        hostname: '127.0.0.1',
        idleTimeout: 0,
        port: 0,
    });
    cleanups.push(() => server.stop(true));
    return { origin: `http://127.0.0.1:${server.port}`, requests };
}

export function inTurn(...answers: readonly Answer[]) {
    let next = 0;
    const answer: Answer = (request) => {
        const current = answers[next];
        next += 1;
        return current ? current(request) : says('Done.');
    };
    return answer;
}

export function says(text: string, promptTokens = 100) {
    return responds([{ text }], promptTokens);
}

export function calls(name: string, args: object, promptTokens = 100) {
    return responds([hausCall(name, args)], promptTokens);
}

export function hausCall(name: string, args: object) {
    return {
        functionCall: { args: { ...args, toolSummary: 'Working' }, name: `mcp_haus_${name}` },
    };
}

export function responds(parts: readonly GeminiPart[], promptTokens = 100) {
    return new Response(`data: ${JSON.stringify(candidate(parts, promptTokens))}\r\n\r\n`, {
        headers: { 'content-type': 'text/event-stream' },
    });
}

export function refuses(status: number, code: string, message: string, details: object[] = []) {
    return Response.json({ error: { code: status, details, message, status: code } }, { status });
}

function candidate(parts: readonly GeminiPart[], promptTokenCount = 100) {
    return {
        candidates: [{ content: { parts, role: 'model' }, finishReason: 'STOP', index: 0 }],
        modelVersion: 'stand-in',
        usageMetadata: {
            cachedContentTokenCount: 40,
            candidatesTokenCount: 10,
            promptTokenCount,
            totalTokenCount: promptTokenCount + 10,
        },
    };
}

export const apiKey: RunnerModelConnection = {
    credential: { key: 'gemini-test-key', kind: 'api-key' },
    credentialVersion: 1,
    id: 'mc_gemini',
    label: 'Gemini',
    provider: 'gemini',
    serverId: 'srv_1',
    webSearch: false,
};

export async function antigravityRig(input: {
    account?: (dataDir: string) => AntigravityAccount;
    answer: Answer;
    hooks?: Partial<IdleCompactionHooks<AntigravityThread>>;
    isConnected?: () => boolean;
    maxAntigravity?: number;
    memory?: MemoryRoom;
    settings?: AntigravitySettings;
    signedIn?: boolean;
    tools?: Partial<RunTools>;
    webSearch?: boolean;
}) {
    const gemini = geminiStandIn(input.answer);
    const logs: string[] = [];
    const dir = await mkdtemp(join(tmpdir(), 'haus-antigravity-'));
    const loginUse = new AntigravityLoginUse(input.isConnected ?? (() => true));
    const harness = createAntigravityHarness({
        account:
            input.account?.(dir) ??
            (({ connection }, profile) =>
                input.signedIn === false
                    ? Promise.resolve({ env: {} })
                    : antigravityAccount({ connection, dataDir: dir, profile })),
        hooks: {
            busy: () => false,
            compacted: () => Promise.resolve(),
            failed: (_agentId, error) => logs.push(String(error)),
            report: () => undefined,
            skipped: (_agentId, reason) => logs.push(reason),
            ...input.hooks,
        },
        log: (line) => logs.push(line),
        loginUse,
        maxAntigravity: input.maxAntigravity ?? 2,
        maxWarm: 4,
        memory: input.memory ?? createMemoryRoom(),
        settings: { env: { GOOGLE_GEMINI_BASE_URL: gemini.origin }, ...input.settings },
    });
    cleanups.push(async () => {
        await harness.close();
        await rm(dir, { force: true, recursive: true });
    });
    const { run } = await startedRun();
    const tools: RunTools = { ...run.tools, ...input.tools };
    const launch = (overrides: Partial<RuntimeLaunch> = {}) => {
        const built: RuntimeLaunch = {
            agentDir: join(dir, overrides.agentId ?? 'agt_1'),
            agentId: 'agt_1',
            connection: { ...apiKey, webSearch: input.webSearch ?? false },
            harness: 'antigravity',
            instructions: 'You are a Haus Task.\n',
            modelId: 'gemini-4-neon',
            policy: taskPolicy,
            reasoningEffort: 'default',
            runId: 'run_1',
            sessionGeneration: 1,
            skillListing: '',
            tools,
            ...overrides,
        };
        return built;
    };
    const open = (resumeFrom?: string, overrides: Partial<RuntimeLaunch> = {}) =>
        harness.factory(launch(overrides)).openSession({ resumeFrom, sessionId: 'agt_1-1' });
    return { dir, gemini, harness, launch, loginUse, logs, open, tools };
}

export async function ask(
    session: RuntimeSession,
    prompt: string,
    request: Partial<TurnRequest> = {}
) {
    const turn = await session.startTurn({ prompt, signal: live(), ...request });
    const events = await eventsOf(turn.events);
    await turn.settle();
    return events;
}

export async function eventsOf(events: AsyncIterable<TurnEvent>) {
    const all: TurnEvent[] = [];
    for await (const event of events) {
        if (event.type !== 'progress') {
            all.push(event);
        }
    }
    return all;
}

export function systemPromptOf(request: GeminiRequest | undefined) {
    return request?.body.systemInstruction?.parts.map(({ text }) => text).join('\n') ?? '';
}

export function toolNamesOf(request: GeminiRequest | undefined) {
    return (request?.body.tools ?? []).flatMap(({ functionDeclarations }) =>
        (functionDeclarations ?? []).map(({ name }) => name)
    );
}

export function textsOf(request: GeminiRequest | undefined) {
    return (request?.body.contents ?? []).flatMap(({ parts }) =>
        parts.map(({ text }) => text ?? '')
    );
}

export function conversationOf(request: GeminiRequest | undefined) {
    return JSON.stringify(request?.body.contents);
}

export const ran = (text: string) =>
    Promise.resolve({ content: [{ text, type: 'text' as const }], isError: false });
