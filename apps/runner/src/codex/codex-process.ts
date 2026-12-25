import { createHash } from 'node:crypto';
import type { ProcessSlot } from '../turn/process-slots.ts';
import { RuntimeResumeRejectedError } from '../turn/resume-rejected.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import { SessionFailureError } from '../turn/turn-failure.ts';
import { codexBinary } from './codex-binary.ts';
import { type CodexSettings, openCodexHome } from './codex-home.ts';
import { codexRateLimitsParams, codexThreadResult } from './codex-messages.ts';
import { type CodexRpc, CodexRpcError, startCodexRpc } from './codex-rpc.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import type { CodexToolServer } from './codex-tool-server.ts';
import type { CodexToolSpecs } from './codex-tools.ts';

const nearLimitPercent = 90;

export type CodexProcess = Awaited<ReturnType<typeof openCodexProcess>>;

export async function openCodexProcess(input: {
    launch: RuntimeLaunch;
    log: (line: string) => void;
    settings: CodexSettings;
    signIn: CodexSignIn;
    slot: ProcessSlot;
    tools: CodexToolSpecs;
    toolServer: CodexToolServer;
}) {
    const { launch, signIn, slot } = input;
    let rpc: CodexRpc | null = null;
    const pass = input.toolServer.admit({
        call: (threadId, call) =>
            rpc?.callTool(threadId, call) ??
            Promise.reject(new Error('Codex has not started yet.')),
        tools: input.tools,
    });
    let lostSignIn: string | null = null;
    let usedPercent = 0;
    try {
        const { baseInstructions, context, cwd, env } = await openCodexHome(
            {
                agentDir: launch.agentDir,
                modelId: launch.modelId,
                tools: pass,
                webSearch: launch.connection.webSearch,
            },
            input.settings
        );
        rpc = startCodexRpc({ command: [codexBinary(), 'app-server'], cwd, env, log: input.log });
        void rpc.exited.then(() => {
            pass.dismiss();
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
        await rpc.request('initialize', {
            capabilities: { experimentalApi: true },
            clientInfo: { name: 'haus-runner', title: 'Haus', version: '0' },
        });
        rpc.notify('initialized');
        await login(rpc, signIn);
        return {
            baseInstructions,
            context,
            cwd,
            lostSignIn: () => lostSignIn,
            nearUsageLimit: () => usedPercent >= nearLimitPercent,
            rpc,
        };
    } catch (error) {
        await rpc?.close();
        pass.dismiss();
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
    const settled = rpc.notified('account/login/completed');
    await rpc.request('account/login/start', credentials);
    await settled;
}

export async function startThread(
    process: CodexProcess,
    launch: RuntimeLaunch,
    options: { ephemeral: boolean }
) {
    const { thread } = codexThreadResult.parse(
        await process.rpc.request('thread/start', {
            ...threadSettings(process, launch),
            environments: [],
            ephemeral: options.ephemeral,
        })
    );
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

function worksAsCodex({ parentAgentId, policy }: RuntimeLaunch) {
    return policy?.kind === 'task' || parentAgentId !== undefined;
}

function rejectResume(error: unknown) {
    if (error instanceof CodexRpcError && error.message.includes('no rollout found')) {
        throw new RuntimeResumeRejectedError('codex-app-server', 'missing', error.message);
    }
    throw error;
}
