import type { AgentReasoningEffort } from '@haus/api';
import * as z from 'zod';
import type { CodexToolServer } from '../codex/codex-tool-server.ts';
import type { McpToolSpecs } from '../codex/codex-tools.ts';
import type { ProcessSlot } from '../turn/process-slots.ts';
import { RuntimeResumeRejectedError } from '../turn/resume-rejected.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import { type AcpClient, AcpError, startAcpClient } from './acp-client.ts';
import { openingFailure } from './antigravity-failure.ts';
import {
    type AntigravitySettings,
    eagerTools,
    openAntigravityHome,
    openAntigravityWorkspace,
} from './antigravity-home.ts';
import type { AntigravityLoginHold } from './antigravity-login-use.ts';
import { antigravityModel } from './antigravity-models.ts';

const conversationId = 'antigravity.google/conversation_id';

const hausCall = z
    .object({
        _meta: z.object({ [conversationId]: z.string() }),
        arguments: z.unknown().optional(),
        name: z.string(),
    })
    .transform(({ _meta, arguments: args, name }) => ({
        args,
        callId: crypto.randomUUID(),
        name,
        threadId: _meta[conversationId],
    }));

const sessionResult = z.object({ sessionId: z.string() });

export type AntigravityAccount = (
    launch: RuntimeLaunch,
    profile: string
) => Promise<{ env: Record<string, string> }>;

export async function openAntigravityProcess(input: {
    account: AntigravityAccount;
    hold: AntigravityLoginHold;
    launch: RuntimeLaunch;
    log: (line: string) => void;
    settings: AntigravitySettings;
    signal: AbortSignal | undefined;
    slot: ProcessSlot;
    tools: McpToolSpecs;
    toolServer: CodexToolServer;
}) {
    const { launch, slot } = input;
    let client: AcpClient | null = null;
    let pass: ReturnType<CodexToolServer['admit']> | null = null;
    try {
        const admitted = input.toolServer.admit({
            call: (sessionId, call) =>
                client?.callTool(sessionId, call) ??
                Promise.reject(new Error('Antigravity has not started yet.')),
            tools: input.tools,
        });
        pass = admitted;
        const cwd = await openAntigravityWorkspace(launch);
        const home = await openAntigravityHome({
            account: (profile) => input.account(launch, profile),
            agentDir: launch.agentDir,
            compactAtTokens:
                input.settings.compactAtTokens ?? antigravityModel(launch.modelId).compactAtTokens,
            server: admitted,
            settings: input.settings,
            tools: input.tools,
        });
        const started = startAcpClient({ ...home, cwd, log: input.log });
        client = started;
        input.hold.started(started);
        void started.exited.then(() => {
            admitted.dismiss();
            slot.release();
        });
        await started.opening(input.signal, () =>
            started.request('initialize', {
                clientCapabilities: {
                    fs: { readTextFile: false, writeTextFile: false },
                    terminal: false,
                },
                clientInfo: { name: 'haus-runner', version: '0' },
                protocolVersion: 1,
            })
        );
        return started;
    } catch (error) {
        await client?.close();
        pass?.dismiss();
        input.hold.release();
        slot.release();
        throw error;
    }
}

export async function openConversation(
    client: AcpClient,
    launch: RuntimeLaunch,
    resumeFrom: string | undefined
) {
    const cwd = await openAntigravityWorkspace(launch);
    const settings = {
        _meta: { antigravity: { ...eagerTools, systemPrompt: { append: launch.instructions } } },
        cwd,
        mcpServers: [],
    };
    try {
        const sessionId = resumeFrom ?? (await startedSession(client, settings));
        if (resumeFrom) {
            await client.request('session/resume', { ...settings, sessionId }).catch(rejectResume);
        }
        await chooseModel(client, sessionId, launch.modelId, launch.reasoningEffort);
        return sessionId;
    } catch (error) {
        throw openingFailure(error, launch.connection);
    }
}

export function chooseModel(
    client: AcpClient,
    sessionId: string,
    modelId: string,
    effort: AgentReasoningEffort
) {
    return client.request('session/set_model', {
        modelId: antigravityModel(modelId).idAt(effort),
        sessionId,
    });
}

export function readHausCall(params: unknown) {
    return hausCall.parse(params);
}

async function startedSession(client: AcpClient, settings: object) {
    return sessionResult.parse(await client.request('session/new', settings)).sessionId;
}

function rejectResume(error: unknown) {
    if (error instanceof AcpError && error.message.includes('Failed to read session')) {
        throw new RuntimeResumeRejectedError('antigravity', 'missing', error.message);
    }
    throw error;
}
