import type { CodexToolServer } from '../codex/codex-tool-server.ts';
import { createCodexToolServer } from '../codex/codex-tool-server.ts';
import type { McpToolSpecs } from '../codex/codex-tools.ts';
import type { IdleCompactionHooks } from '../idle-compaction/idle-compaction-scheduler.ts';
import { idleCompactionMinTokens } from '../idle-compaction/idle-compaction.ts';
import { toolDescriptionsFor } from '../tools/tool-descriptions.ts';
import type { MemoryRoom } from '../turn/memory-room.ts';
import { createPooledHarness, digest } from '../turn/pooled-harness.ts';
import type { ProcessSlot } from '../turn/process-slots.ts';
import type { OpenSessionOptions, RuntimeLaunch } from '../turn/runtime-driver.ts';
import type { AcpClient } from './acp-client.ts';
import type { AntigravitySettings } from './antigravity-home.ts';
import type { AntigravityLoginHold, AntigravityLoginUse } from './antigravity-login-use.ts';
import { AntigravityMessages } from './antigravity-messages.ts';
import { antigravityModel } from './antigravity-models.ts';
import {
    type AntigravityAccount,
    openAntigravityProcess,
    openConversation,
    readHausCall,
} from './antigravity-process.ts';
import { antigravitySession } from './antigravity-session.ts';
import { AntigravityThread } from './antigravity-thread.ts';
import { antigravityToolSpecs } from './antigravity-tools.ts';

const largestWarmBytes = 500 * 1024 * 1024;

export function createAntigravityHarness(options: {
    account: AntigravityAccount;
    env?: Readonly<Record<string, string | undefined>>;
    hooks: IdleCompactionHooks<AntigravityThread>;
    log: (line: string) => void;
    loginUse: AntigravityLoginUse;
    maxAntigravity: number;
    maxWarm: number;
    memory: MemoryRoom;
    settings?: AntigravitySettings;
}) {
    const minTokens = idleCompactionMinTokens(options.env ?? process.env);
    const settings = options.settings ?? {};
    const toolServer: CodexToolServer = createCodexToolServer(readHausCall);

    const threadOf = (
        client: AcpClient,
        hold: AntigravityLoginHold,
        launch: RuntimeLaunch,
        threadId: string,
        tools: McpToolSpecs,
        processDir = launch.agentDir
    ) =>
        new AntigravityThread(client, hold, threadId, {
            compactAtTokens:
                settings.compactAtTokens ?? antigravityModel(launch.modelId).compactAtTokens,
            effort: launch.reasoningEffort,
            messages: new AntigravityMessages(launch.agentDir, threadId, processDir, options.log),
            minTokens,
            modelId: launch.modelId,
            tools,
        });

    const openThread = async (
        launch: RuntimeLaunch,
        tools: McpToolSpecs,
        { resumeFrom, signal }: OpenSessionOptions,
        slot: ProcessSlot
    ) => {
        const hold = options.loginUse.hold(launch.connection);
        const client = await openAntigravityProcess({
            account: options.account,
            hold,
            launch,
            log: options.log,
            settings,
            signal,
            slot,
            tools,
            toolServer,
        });
        try {
            const threadId = await client.opening(signal, () =>
                openConversation(client, launch, resumeFrom)
            );
            return threadOf(client, hold, launch, threadId, tools);
        } catch (error) {
            await client.close();
            throw error;
        }
    };

    const openSubagent = async (
        launch: RuntimeLaunch,
        tools: McpToolSpecs,
        { client, hold, messages }: AntigravityThread
    ) => {
        const threadId = await openConversation(client, launch, undefined);
        const leave = () =>
            client.alive
                ? client.request('session/close', { sessionId: threadId })
                : Promise.resolve();
        return antigravitySession({
            close: leave,
            isResume: false,
            isStored: false,
            launch,
            park: leave,
            thread: threadOf(client, hold, launch, threadId, tools, messages.processDir),
        });
    };

    const harness = createPooledHarness<AntigravityThread>({
        harness: 'antigravity',
        hooks: options.hooks,
        largestWarmBytes,
        maxProcesses: options.maxAntigravity,
        maxWarm: options.maxWarm,
        memory: options.memory,
        prepare(launch) {
            const tools = antigravityToolSpecs(toolDescriptionsFor(launch.policy));
            const fingerprint = digest(JSON.stringify(tools));
            const { id, webSearch } = launch.connection;
            return {
                fingerprint,
                launchKey: digest(
                    JSON.stringify([
                        fingerprint,
                        launch.modelId,
                        launch.instructions,
                        id,
                        launch.connection.credential,
                        webSearch,
                    ])
                ),
                openSubagent: (parent) => openSubagent(launch, tools, parent),
                openThread: (session, slot) => openThread(launch, tools, session, slot),
                session(deps) {
                    const { hold } = deps.thread;
                    hold.working();
                    return antigravitySession({
                        ...deps,
                        launch,
                        async park() {
                            await deps.park();
                            hold.idle();
                        },
                    });
                },
            };
        },
    });

    return {
        async close() {
            await harness.close();
            await toolServer.close();
        },
        factory: harness.factory,
        get inUse() {
            return harness.inUse;
        },
        release: harness.release,
        setIdleCompaction: harness.setIdleCompaction,
    };
}
