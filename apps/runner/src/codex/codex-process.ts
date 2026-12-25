import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessSlot } from '../turn/process-slots.ts';
import {
    type RuntimeResumeRejection,
    RuntimeResumeRejectedError,
} from '../turn/resume-rejected.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import { SessionFailureError } from '../turn/turn-failure.ts';
import { codexBinary } from './codex-binary.ts';
import { type CodexSettings, openCodexHome } from './codex-home.ts';
import { codexThreadResult } from './codex-messages.ts';
import { type CodexRpc, CodexRpcError, startCodexRpc } from './codex-rpc.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import type { CodexToolSpecs } from './codex-tools.ts';
import { CodexTotals } from './codex-totals.ts';

export type CodexProcess = Awaited<ReturnType<typeof openCodexProcess>>;

export async function openCodexProcess(input: {
    launch: RuntimeLaunch;
    log: (line: string) => void;
    settings: CodexSettings;
    signal: AbortSignal | undefined;
    signIn: CodexSignIn;
    slot: ProcessSlot;
}) {
    const { launch, signal, signIn, slot } = input;
    let rpc: CodexRpc | null = null;
    let lostSignIn: string | null = null;
    try {
        const { context, cwd, env, home } = await openCodexHome(
            {
                agentDir: launch.agentDir,
                modelId: launch.modelId,
                webSearch: launch.connection.webSearch,
            },
            input.settings
        );
        rpc = startCodexRpc({ command: [codexBinary(), 'app-server'], cwd, env, log: input.log });
        void rpc.exited.then(() => slot.release());
        rpc.serve('account/chatgptAuthTokens/refresh', async () => {
            try {
                const renewed = await signIn.renew();
                lostSignIn = null;
                return renewed;
            } catch (error) {
                lostSignIn = textOfError(error);
                throw error;
            }
        });
        const totals = new CodexTotals();
        rpc.observe('thread/tokenUsage/updated', totals.observe);
        const started = rpc;
        await started.opening(signal, async () => {
            await started.request('initialize', {
                capabilities: { experimentalApi: true },
                clientInfo: { name: 'haus-runner', title: 'Haus', version: '0' },
            });
            started.notify('initialized');
            await login(started, signIn);
        });
        return {
            context,
            cwd,
            home,
            isNewAnswer: (threadId: string) => totals.grew(threadId),
            lostSignIn: () => lostSignIn,
            rpc,
        };
    } catch (error) {
        await rpc?.close();
        slot.release();
        throw error;
    }
}

async function login(rpc: CodexRpc, signIn: CodexSignIn) {
    const credentials = await signIn.login().catch((error: unknown) => {
        throw new SessionFailureError({
            category: 'access',
            severity: 'error',
            title: textOfError(error),
            type: 'session-failure',
        });
    });
    await Promise.all([
        rpc.notified('account/login/completed'),
        rpc.request('account/login/start', credentials),
    ]);
}

export async function startThread(
    { cwd, home, rpc }: CodexProcess,
    launch: RuntimeLaunch,
    options: { ephemeral: boolean; tools: CodexToolSpecs }
) {
    const { thread } = codexThreadResult.parse(
        await rpc.request('thread/start', {
            ...threadSettings(cwd, launch),
            dynamicTools: options.tools,
            environments: [],
            ephemeral: options.ephemeral,
        })
    );
    if (!options.ephemeral) {
        await writeFile(receiptOf(home, thread.id), digest(launch.instructions));
    }
    return thread.id;
}

export async function resumeThread(
    { cwd, home, rpc }: CodexProcess,
    launch: RuntimeLaunch,
    threadId: string
) {
    await rpc
        .request('thread/resume', {
            ...threadSettings(cwd, launch),
            excludeTurns: true,
            threadId,
        })
        .catch(rejectResume);
    const receipt = receiptOf(home, threadId);
    const next = digest(launch.instructions);
    if ((await readReceipt(receipt)) === next) {
        return threadId;
    }
    await rpc.request('thread/inject_items', {
        items: [
            {
                content: [{ text: launch.instructions, type: 'input_text' }],
                role: 'developer',
                type: 'message',
            },
        ],
        threadId,
    });
    await writeFile(receipt, next);
    return threadId;
}

export function digest(text: string) {
    return createHash('sha256').update(text).digest('hex');
}

function threadSettings(cwd: string, launch: RuntimeLaunch) {
    return {
        approvalPolicy: 'never',
        cwd,
        developerInstructions: launch.instructions,
        model: launch.modelId,
        sandbox: 'read-only',
    };
}

function textOfError(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

function receiptOf(home: string, threadId: string) {
    return join(home, `instructions-${threadId}`);
}

async function readReceipt(path: string) {
    const file = Bun.file(path);
    return (await file.exists()) ? await file.text() : null;
}

const refusedResumes: readonly (readonly [string, RuntimeResumeRejection])[] = [
    ['no rollout found', 'missing'],
    ['failed to read session metadata', 'invalid-state'],
];

function rejectResume(error: unknown) {
    if (error instanceof CodexRpcError) {
        const refused = refusedResumes.find(([text]) => error.message.includes(text));
        if (refused) {
            throw new RuntimeResumeRejectedError('codex-app-server', refused[1], error.message);
        }
    }
    throw error;
}
