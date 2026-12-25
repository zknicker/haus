import { CompactingPool } from '../idle-compaction/compacting-pool.ts';
import { idleCompactionOwner } from '../idle-compaction/idle-compaction-owner.ts';
import type {
    IdleCompactionGate,
    IdleCompactionHooks,
} from '../idle-compaction/idle-compaction-scheduler.ts';
import { idleCompactionMinTokens } from '../idle-compaction/idle-compaction.ts';
import { toolDescriptionsFor } from '../tools/tool-descriptions.ts';
import { type ProcessSlot, ProcessSlots } from '../turn/process-slots.ts';
import type {
    OpenSessionOptions,
    RuntimeDriverFactory,
    RuntimeLaunch,
} from '../turn/runtime-driver.ts';
import { warmIdleMs } from '../turn/warm-pool.ts';
import { accountOf, type CodexAccount, codexAccount } from './codex-account.ts';
import type { CodexSettings } from './codex-home.ts';
import { residentBytes } from './codex-memory.ts';
import { digest, openCodexProcess, resumeThread, startThread } from './codex-process.ts';
import { codexSession } from './codex-session.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import { CodexThread } from './codex-thread.ts';
import { type CodexToolNews, codexToolNews } from './codex-tool-news.ts';
import { createCodexToolServer } from './codex-tool-server.ts';
import { type CodexToolSpecs, codexToolSpecs } from './codex-tools.ts';

const expiryIntervalMs = 60_000;
const keptForCaptains = 2;
const largestWarmBytes = 300 * 1024 * 1024;

export function createCodexHarness(options: {
    env?: Readonly<Record<string, string | undefined>>;
    hooks: IdleCompactionHooks<CodexThread>;
    log: (line: string) => void;
    maxCodex: number;
    largestWarmBytes?: number;
    maxWarm: number;
    settings?: CodexSettings;
    signIn: (launch: RuntimeLaunch) => CodexSignIn;
    toolSpecs?: () => CodexToolSpecs;
}) {
    const mostWarmBytes = options.largestWarmBytes ?? largestWarmBytes;
    const minTokens = idleCompactionMinTokens(options.env ?? process.env);
    const pool = new CompactingPool<CodexThread>({
        hooks: options.hooks,
        idleMs: warmIdleMs,
        maxWarm: options.maxWarm,
    });
    const running = new Map<string, CodexThread>();
    const closeAll = (threads: readonly CodexThread[]) =>
        Promise.all(threads.map((thread) => thread.close()));
    const slots = new ProcessSlots({
        evict: () => void closeAll(pool.evictOldest()),
        limit: options.maxCodex,
    });
    const taskTurns = new ProcessSlots({
        evict: () => undefined,
        limit: Math.max(1, options.maxCodex - keptForCaptains),
    });
    const expiry = setInterval(() => void closeAll(pool.expire(Date.now())), expiryIntervalMs);
    expiry.unref();
    const toolServer = createCodexToolServer();

    const threadOf = (
        process: CodexThread['process'],
        threadId: string,
        launch: RuntimeLaunch,
        tools: CodexToolSpecs,
        told: { account: CodexAccount | null; toolNews: CodexToolNews | null }
    ) =>
        new CodexThread(process, threadId, {
            ...told,
            minTokens,
            modelId: launch.modelId,
            tools,
        });

    const openThread = async (
        launch: RuntimeLaunch,
        launchKey: string,
        tools: CodexToolSpecs,
        session: OpenSessionOptions,
        turnSlot: ProcessSlot | null
    ) => {
        const { resumeFrom, signal } = session;
        if (resumeFrom) {
            const claim = await pool.claim(
                launch.agentId,
                { launchKey, nativeSessionId: resumeFrom },
                Date.now(),
                session
            );
            await closeAll(claim.closing);
            if (claim.process?.alive) {
                reportWait(session, turnSlot);
                return claim.process;
            }
        } else {
            await closeAll(pool.take(launch.agentId));
        }
        const slot = turnSlot ? await slots.acquire(signal) : slots.takeNow();
        reportWait(session, turnSlot, slot);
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
                    : startThread(process, launch, { ephemeral: false, history: session.history })
            );
            const [account, toolNews] = await Promise.all([
                codexAccount(launch, process.account, threadId),
                codexToolNews(launch.agentDir, threadId, tools),
            ]);
            return threadOf(process, threadId, launch, tools, { account, toolNews });
        } catch (error) {
            await process.rpc.close();
            throw error;
        }
    };

    const openSubagent = async (
        launch: RuntimeLaunch,
        parentAgentId: string,
        tools: CodexToolSpecs
    ) => {
        const process = running.get(parentAgentId)?.process;
        if (!process) {
            throw new Error('The Agent that started this subagent is no longer running.');
        }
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
            thread: threadOf(process, threadId, launch, tools, { account: null, toolNews: null }),
        });
    };

    const factory: RuntimeDriverFactory = (launch) => {
        const tools = options.toolSpecs?.() ?? codexToolSpecs(toolDescriptionsFor(launch.policy));
        const fingerprint = digest(JSON.stringify(tools));
        const launchKey = digest(
            JSON.stringify([
                fingerprint,
                launch.modelId,
                launch.instructions,
                launch.connection.id,
                launch.connection.webSearch,
                accountOf(launch.connection),
            ])
        );
        return {
            bootstrapFingerprint: () => Promise.resolve(fingerprint),
            harness: 'codex-app-server',
            async openSession(session) {
                session.signal?.throwIfAborted();
                if (launch.parent) {
                    return await openSubagent(launch, launch.parent.agentId, tools);
                }
                const turnSlot =
                    launch.policy?.kind === 'task' ? await taskTurns.acquire(session.signal) : null;
                const leave = () => {
                    running.delete(launch.agentId);
                    turnSlot?.release();
                };
                const thread = await openThread(launch, launchKey, tools, session, turnSlot).catch(
                    (error: unknown) => {
                        turnSlot?.release();
                        throw error;
                    }
                );
                thread.owner = idleCompactionOwner(launch);
                running.set(launch.agentId, thread);
                return codexSession({
                    close() {
                        leave();
                        return thread.close();
                    },
                    isResume: session.resumeFrom !== undefined,
                    isStored: session.resumeFrom !== undefined || session.history !== undefined,
                    launch,
                    async park() {
                        leave();
                        const { rpc } = thread.process;
                        if (rpc.alive && residentBytes(rpc.pid) > mostWarmBytes) {
                            await thread.close();
                        } else if (rpc.alive) {
                            void closeAll(
                                pool.park(
                                    launch.agentId,
                                    { launchKey, nativeSessionId: thread.threadId },
                                    thread,
                                    Date.now(),
                                    {
                                        idleCompaction: launch.policy?.idleCompaction ?? true,
                                        idleMs: launch.policy?.warmIdleMs ?? warmIdleMs,
                                    }
                                )
                            );
                            slots.parked();
                        }
                    },
                    thread,
                });
            },
        };
    };

    return {
        async close() {
            clearInterval(expiry);
            await closeAll([...pool.drain(), ...running.values()]);
            await toolServer.close();
        },
        factory,
        get inUse() {
            return slots.inUse;
        },
        release: (agentId: string) => closeAll(pool.take(agentId)),
        setIdleCompaction(gate: IdleCompactionGate) {
            pool.setIdleCompaction(gate);
        },
    };
}

function reportWait({ onSlotWait }: OpenSessionOptions, ...slots: (ProcessSlot | null)[]) {
    const waits = slots.flatMap((slot) => slot?.waitedMs ?? []);
    if (waits.length > 0) {
        onSlotWait?.(waits.reduce((sum, ms) => sum + ms, 0));
    }
}
