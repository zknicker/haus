import type { IdleCompactionHooks } from '../idle-compaction/idle-compaction-scheduler.ts';
import { idleCompactionMinTokens } from '../idle-compaction/idle-compaction.ts';
import { toolDescriptionsFor } from '../tools/tool-descriptions.ts';
import type { MemoryRoom } from '../turn/memory-room.ts';
import { createPooledHarness, digest } from '../turn/pooled-harness.ts';
import type { ProcessSlot } from '../turn/process-slots.ts';
import type { OpenSessionOptions, RuntimeLaunch } from '../turn/runtime-driver.ts';
import { accountOf, codexAccount } from './codex-account.ts';
import type { CodexSettings } from './codex-home.ts';
import { openCodexProcess, resumeThread, startThread } from './codex-process.ts';
import { codexSession } from './codex-session.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import { CodexThread } from './codex-thread.ts';
import { codexToolNews } from './codex-tool-news.ts';
import { createCodexToolServer } from './codex-tool-server.ts';
import { type CodexToolSpecs, codexToolSpecs } from './codex-tools.ts';

const largestWarmBytes = 300 * 1024 * 1024;

export function createCodexHarness(options: {
    env?: Readonly<Record<string, string | undefined>>;
    hooks: IdleCompactionHooks<CodexThread>;
    log: (line: string) => void;
    maxCodex: number;
    largestWarmBytes?: number;
    maxWarm: number;
    memory: MemoryRoom;
    settings?: CodexSettings;
    signIn: (launch: RuntimeLaunch) => CodexSignIn;
    toolSpecs?: () => CodexToolSpecs;
}) {
    const minTokens = idleCompactionMinTokens(options.env ?? process.env);
    const toolServer = createCodexToolServer();

    const openThread = async (
        launch: RuntimeLaunch,
        tools: CodexToolSpecs,
        { history, resumeFrom, signal }: OpenSessionOptions,
        slot: ProcessSlot
    ) => {
        const process = await openCodexProcess({
            launch,
            log: options.log,
            settings: options.settings ?? {},
            signal,
            signIn: options.signIn(launch),
            slot,
            tools,
            toolServer,
        });
        try {
            const threadId = await process.rpc.opening(signal, () =>
                resumeFrom
                    ? resumeThread(process, launch, resumeFrom)
                    : startThread(process, launch, { ephemeral: false, history })
            );
            const [account, toolNews] = await Promise.all([
                codexAccount(launch, process.account, threadId),
                codexToolNews(launch.agentDir, threadId, tools),
            ]);
            return new CodexThread(process, threadId, {
                account,
                minTokens,
                modelId: launch.modelId,
                toolNews,
                tools,
            });
        } catch (error) {
            await process.rpc.close();
            throw error;
        }
    };

    const openSubagent = async (
        launch: RuntimeLaunch,
        tools: CodexToolSpecs,
        { process }: CodexThread
    ) => {
        const threadId = await startThread(process, launch, { ephemeral: true });
        const leave = () =>
            process.rpc.alive
                ? process.rpc.request('thread/unsubscribe', { threadId })
                : Promise.resolve();
        return codexSession({
            close: leave,
            isResume: false,
            isStored: false,
            launch,
            park: leave,
            thread: new CodexThread(process, threadId, {
                account: null,
                minTokens,
                modelId: launch.modelId,
                toolNews: null,
                tools,
            }),
        });
    };

    const harness = createPooledHarness<CodexThread>({
        harness: 'codex-app-server',
        hooks: options.hooks,
        largestWarmBytes: options.largestWarmBytes ?? largestWarmBytes,
        maxProcesses: options.maxCodex,
        maxWarm: options.maxWarm,
        memory: options.memory,
        prepare(launch) {
            const tools =
                options.toolSpecs?.() ?? codexToolSpecs(toolDescriptionsFor(launch.policy));
            const fingerprint = digest(JSON.stringify(tools));
            return {
                fingerprint,
                launchKey: digest(
                    JSON.stringify([
                        fingerprint,
                        launch.modelId,
                        launch.instructions,
                        launch.connection.id,
                        launch.connection.webSearch,
                        accountOf(launch.connection),
                    ])
                ),
                openSubagent: (parent) => openSubagent(launch, tools, parent),
                openThread: (session, slot) => openThread(launch, tools, session, slot),
                session: (deps) => codexSession({ ...deps, launch }),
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
