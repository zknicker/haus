import { createHash } from 'node:crypto';
import { type CarriedHistory, fittedHistory } from '../turn/carried-history.ts';
import type { ProcessSlot } from '../turn/process-slots.ts';
import {
    type RuntimeResumeRejection,
    RuntimeResumeRejectedError,
} from '../turn/resume-rejected.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import { SessionFailureError } from '../turn/turn-failure.ts';
import { codexBinary } from './codex-binary.ts';
import { codexHistoryItems } from './codex-history.ts';
import { type CodexSettings, openCodexHome } from './codex-home.ts';
import { codexRateLimitsParams, codexThreadResult } from './codex-messages.ts';
import { type CodexRpc, CodexRpcError, startCodexRpc } from './codex-rpc.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import type { CodexToolServer } from './codex-tool-server.ts';
import type { CodexToolSpecs } from './codex-tools.ts';
import { CodexTotals } from './codex-totals.ts';

const nearLimitPercent = 90;

export type CodexProcess = Awaited<ReturnType<typeof openCodexProcess>>;

export async function openCodexProcess(input: {
    launch: RuntimeLaunch;
    log: (line: string) => void;
    settings: CodexSettings;
    signal: AbortSignal | undefined;
    signIn: CodexSignIn;
    slot: ProcessSlot;
    tools: CodexToolSpecs;
    toolServer: CodexToolServer;
}) {
    const { launch, signal, signIn, slot } = input;
    let rpc: CodexRpc | null = null;
    let pass: ReturnType<CodexToolServer['admit']> | null = null;
    let lostSignIn: string | null = null;
    let usedPercent = 0;
    let account = '';
    try {
        const admitted = input.toolServer.admit({
            call: (threadId, call) =>
                rpc?.callTool(threadId, call) ??
                Promise.reject(new Error('Codex has not started yet.')),
            tools: input.tools,
        });
        pass = admitted;
        const { baseInstructions, context, cwd, env } = await openCodexHome(
            {
                agentDir: launch.agentDir,
                modelId: launch.modelId,
                tools: admitted,
                webSearch: launch.connection.webSearch,
            },
            input.settings
        );
        rpc = startCodexRpc({ command: [codexBinary(), 'app-server'], cwd, env, log: input.log });
        void rpc.exited.then(() => {
            admitted.dismiss();
            slot.release();
        });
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
        rpc.observe('account/rateLimits/updated', (params) => {
            const { primary, secondary } = codexRateLimitsParams.parse(params).rateLimits;
            usedPercent = Math.max(primary?.usedPercent ?? 0, secondary?.usedPercent ?? 0);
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
            account = await login(started, signIn);
        });
        return {
            account,
            baseInstructions,
            context,
            cwd,
            isNewAnswer: (threadId: string) => totals.grew(threadId),
            lostSignIn: () => lostSignIn,
            nearUsageLimit: () => usedPercent >= nearLimitPercent,
            rpc,
        };
    } catch (error) {
        await rpc?.close();
        pass?.dismiss();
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
    return credentials.type === 'apiKey' ? credentials.apiKey : credentials.chatgptAccountId;
}

export async function startThread(
    process: CodexProcess,
    launch: RuntimeLaunch,
    options: { ephemeral: boolean; history?: CarriedHistory }
) {
    const { thread } = codexThreadResult.parse(
        await process.rpc.request('thread/start', {
            ...threadSettings(process, launch),
            environments: [],
            ephemeral: options.ephemeral,
        })
    );
    if (options.history) {
        const entries = fittedHistory(options.history, process.context.contextWindow);
        await process.rpc.request('thread/inject_items', {
            items: codexHistoryItems(entries),
            threadId: thread.id,
        });
    }
    return thread.id;
}

export async function resumeThread(process: CodexProcess, launch: RuntimeLaunch, threadId: string) {
    await process.rpc
        .request('thread/resume', {
            ...threadSettings(process, launch),
            excludeTurns: true,
            threadId,
        })
        .catch(rejectResume);
    return threadId;
}

export function digest(text: string) {
    return createHash('sha256').update(text).digest('hex');
}

function threadSettings({ baseInstructions, cwd }: CodexProcess, launch: RuntimeLaunch) {
    return {
        approvalPolicy: 'never',
        baseInstructions: worksAsCodex(launch)
            ? `${baseInstructions}\n\n${launch.instructions}`
            : launch.instructions,
        cwd,
        model: launch.modelId,
        sandbox: 'read-only',
    };
}

function textOfError(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

function worksAsCodex({ parent, policy }: RuntimeLaunch) {
    return (parent?.kind ?? policy?.kind) === 'task';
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
