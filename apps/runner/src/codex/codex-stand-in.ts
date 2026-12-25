import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import type { RunnerModelConnection, RunnerSessionPolicy } from '@haus/api';
import type { IdleCompactionHooks } from '../idle-compaction/idle-compaction-scheduler.ts';
import { createConnectionBook } from '../model-connections/connection-book.ts';
import { connectionModels, piProviderFor } from '../pi/pi-models.ts';
import type { RunTools } from '../run-context.ts';
import { cleanups, startedRun } from '../runner-test-server.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { createCodexHarness } from './codex-driver.ts';
import type { CodexSettings } from './codex-home.ts';
import { type CodexSignIn, codexSignIn } from './codex-sign-in.ts';
import type { CodexThread } from './codex-thread.ts';
import type { CodexToolSpecs } from './codex-tools.ts';

export interface OpenAiRequest {
    readonly authorization: string | null;
    readonly body: Record<string, unknown>;
    readonly input: readonly Record<string, unknown>[];
}

type Answer = (request: OpenAiRequest) => Promise<Response> | Response;

export function openAiStandIn(answer: Answer) {
    const requests: OpenAiRequest[] = [];
    const server = Bun.serve({
        async fetch(request) {
            const { pathname } = new URL(request.url);
            if (pathname !== '/v1/responses') {
                return new Response(null, { status: 404 });
            }
            if (request.method !== 'POST') {
                return new Response(null, { status: 426 });
            }
            const bytes = new Uint8Array(await request.arrayBuffer());
            const json =
                request.headers.get('content-encoding') === 'zstd'
                    ? zstdDecompressSync(bytes)
                    : bytes;
            const body = JSON.parse(new TextDecoder().decode(json)) as Record<string, unknown>;
            const seen: OpenAiRequest = {
                authorization: request.headers.get('authorization'),
                body,
                input: Array.isArray(body.input) ? body.input : [],
            };
            requests.push(seen);
            return await answer(seen);
        },
        hostname: '127.0.0.1',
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
        return current ? current(request) : says('msg_last', 'Done.');
    };
    return answer;
}

export function says(id: string, text: string, inputTokens = 100) {
    return responds(
        [
            {
                content: [{ annotations: [], text, type: 'output_text' }],
                id,
                role: 'assistant',
                status: 'completed',
                type: 'message',
            },
        ],
        inputTokens
    );
}

export function calls(id: string, name: string, args: object, inputTokens = 100) {
    return responds([toolCall(id, name, args)], inputTokens);
}

export function toolCall(id: string, name: string, args: object) {
    return {
        arguments: JSON.stringify(args),
        call_id: id,
        id: `fc_${id}`,
        name,
        namespace: 'mcp__haus',
        type: 'function_call',
    };
}

export function responds(items: readonly Record<string, unknown>[], inputTokens = 100) {
    const events = [
        { response: { id: 'resp_1' }, type: 'response.created' },
        ...items.flatMap((item, index) => [
            { item, output_index: index, type: 'response.output_item.added' },
            { item, output_index: index, type: 'response.output_item.done' },
        ]),
        {
            response: {
                id: 'resp_1',
                usage: {
                    input_tokens: inputTokens,
                    input_tokens_details: { cached_tokens: 40 },
                    output_tokens: 10,
                    output_tokens_details: { reasoning_tokens: 0 },
                    total_tokens: inputTokens + 10,
                },
            },
            type: 'response.completed',
        },
    ];
    return streamed(events);
}

export function streamed(events: readonly (Record<string, unknown> & { type: string })[]) {
    return new Response(
        events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''),
        { headers: { 'content-type': 'text/event-stream' } }
    );
}

export function failsWith(code: string) {
    const events = [
        { response: { id: 'resp_1' }, type: 'response.created' },
        { response: { error: { code, message: code }, id: 'resp_1' }, type: 'response.failed' },
    ];
    return () => streamed(events);
}

export function chatGptToken(name: string, accountId = 'acct_1') {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return [
        part({ alg: 'none' }),
        part({
            exp: 4_000_000_000,
            'https://api.openai.com/auth': {
                chatgpt_account_id: accountId,
                chatgpt_plan_type: 'pro',
                chatgpt_user_id: 'user_1',
            },
            name,
        }),
        `signature-${name}`,
    ].join('.');
}

export function chatGptConnection(name: string, accountId = 'acct_1') {
    const connection: RunnerModelConnection = {
        credential: {
            credential: {
                access: chatGptToken(name, accountId),
                accountId,
                expires: 4_000_000_000_000,
                refresh: `refresh-${name}`,
            },
            kind: 'oauth',
        },
        credentialVersion: 1,
        id: 'mc_chatgpt',
        label: 'ChatGPT',
        provider: 'chatgpt',
        serverId: 'srv_1',
        webSearch: true,
    };
    return connection;
}

export function apiKeyConnection(key: string) {
    const connection: RunnerModelConnection = {
        ...chatGptConnection('unused'),
        credential: { key, kind: 'api-key' },
    };
    return connection;
}

export const captainPolicy: RunnerSessionPolicy = {
    idleCompaction: true,
    kind: 'captain',
    memoryPath: null,
    rulePaths: [],
    task: null,
    warmIdleMs: 60 * 60_000,
};

const taskPolicy: RunnerSessionPolicy = {
    ...captainPolicy,
    idleCompaction: false,
    kind: 'task',
    warmIdleMs: 10 * 60_000,
};

export async function codexRig(input: {
    answer: Answer;
    connection?: RunnerModelConnection;
    maxCodex?: number;
    hooks?: Partial<IdleCompactionHooks<CodexThread>>;
    largestWarmBytes?: number;
    settings?: CodexSettings;
    signIn?: Partial<CodexSignIn>;
    toolSpecs?: () => CodexToolSpecs;
    tools?: Partial<RunTools>;
}) {
    const connection = input.connection ?? chatGptConnection('first');
    const openAi = openAiStandIn(input.answer);
    const book = createConnectionBook();
    await book.replace([connection]);
    const logs: string[] = [];
    const harness = createCodexHarness({
        hooks: {
            busy: () => false,
            compacted: () => Promise.resolve(),
            failed: (_agentId, error) => logs.push(String(error)),
            report: () => Promise.resolve(),
            skipped: (_agentId, reason) => logs.push(reason),
            ...input.hooks,
        },
        log: (line) => logs.push(line),
        maxCodex: input.maxCodex ?? 2,
        maxWarm: 4,
        ...(input.largestWarmBytes ? { largestWarmBytes: input.largestWarmBytes } : {}),
        settings: { origin: openAi.origin, ...input.settings },
        signIn: (launch) => ({
            ...codexSignIn({
                book,
                connectionId: launch.connection.id,
                refresher: connectionModels({
                    book,
                    connectionId: launch.connection.id,
                    link: { send: () => undefined },
                    provider: piProviderFor(launch.connection.provider),
                }),
            }),
            ...input.signIn,
        }),
        ...(input.toolSpecs ? { toolSpecs: input.toolSpecs } : {}),
    });
    cleanups.push(async () => {
        await harness.close();
    });
    const dir = await mkdtemp(join(tmpdir(), 'haus-codex-'));
    cleanups.push(() => rm(dir, { force: true, recursive: true }));
    const { run } = await startedRun();
    const tools: RunTools = { ...run.tools, ...input.tools };
    const launch = (overrides: Partial<RuntimeLaunch> = {}) => {
        const built: RuntimeLaunch = {
            agentDir: join(dir, overrides.agentId ?? 'agt_1'),
            agentId: 'agt_1',
            connection,
            harness: 'codex-app-server',
            instructions: 'You are a Haus Task.\n',
            modelId: 'gpt-6.2-sol',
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
    return { book, connection, dir, harness, launch, logs, open, openAi, tools };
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

export async function filesUnder(dir: string) {
    const names = await readdir(dir, { recursive: true });
    const files: { bytes: Buffer; name: string }[] = [];
    for (const name of names) {
        const path = join(dir, name);
        if ((await stat(path)).isFile()) {
            files.push({ bytes: await readFile(path), name });
        }
    }
    return files;
}
