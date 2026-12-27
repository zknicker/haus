import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CompactingPool } from '../idle-compaction/compacting-pool.ts';
import { idleCompactionOwner } from '../idle-compaction/idle-compaction-owner.ts';
import type {
    IdleCompactionGate,
    IdleCompactionHooks,
} from '../idle-compaction/idle-compaction-scheduler.ts';
import type { IdleCompactable, IdleCompactionOwner } from '../idle-compaction/idle-compaction.ts';
import type { MemoryRoom } from './memory-room.ts';
import { type ProcessSlot, ProcessSlots } from './process-slots.ts';
import type {
    HarnessId,
    OpenSessionOptions,
    RuntimeDriverFactory,
    RuntimeLaunch,
    RuntimeSession,
} from './runtime-driver.ts';
import { warmIdleMs } from './warm-pool.ts';

const expiryIntervalMs = 60_000;
const keptForCaptains = 2;

export interface PooledThread extends IdleCompactable {
    close(): Promise<unknown>;
    owner: IdleCompactionOwner | null;
    readonly pid: number;
    readonly threadId: string;
}

export interface PooledLaunch<Thread extends PooledThread> {
    readonly fingerprint: string;
    readonly launchKey: string;
    openSubagent(parent: Thread): Promise<RuntimeSession>;
    openThread(session: OpenSessionOptions, slot: ProcessSlot): Promise<Thread>;
    session(input: {
        close(): Promise<unknown>;
        isResume: boolean;
        isStored: boolean;
        park(): Promise<unknown>;
        thread: Thread;
    }): RuntimeSession;
}

export function createPooledHarness<Thread extends PooledThread>(options: {
    harness: HarnessId;
    hooks: IdleCompactionHooks<Thread>;
    largestWarmBytes: number;
    maxProcesses: number;
    maxWarm: number;
    memory: MemoryRoom;
    prepare(launch: RuntimeLaunch): PooledLaunch<Thread>;
}) {
    const pool = new CompactingPool<Thread>({
        hooks: options.hooks,
        idleMs: warmIdleMs,
        maxWarm: options.maxWarm,
        onCompactionEnd: () => slots.parked(),
    });
    const running = new Map<string, Thread>();
    const closeAll = (threads: readonly Thread[]) =>
        Promise.all(threads.map((thread) => thread.close()));
    const slots = new ProcessSlots({
        evict: () => void closeAll(pool.evictOldest()),
        limit: options.maxProcesses,
    });
    options.memory.join({
        closeOldest: () => closeAll(pool.evictOldest()),
        oldestParkedAt: () => pool.oldestParkedAt,
    });
    const taskTurns = new ProcessSlots({
        evict: () => undefined,
        limit: Math.max(1, options.maxProcesses - keptForCaptains),
    });
    const expiry = setInterval(() => void closeAll(pool.expire(Date.now())), expiryIntervalMs);
    expiry.unref();

    const openThread = async (
        agentId: string,
        prepared: PooledLaunch<Thread>,
        session: OpenSessionOptions,
        turnSlot: ProcessSlot | null
    ) => {
        const { resumeFrom, signal } = session;
        if (resumeFrom) {
            const claim = await pool.claim(
                agentId,
                { launchKey: prepared.launchKey, nativeSessionId: resumeFrom },
                Date.now(),
                session
            );
            await closeAll(claim.closing);
            if (claim.process?.alive) {
                reportWait(session, turnSlot);
                return claim.process;
            }
        } else {
            await closeAll(pool.take(agentId));
        }
        const slot = turnSlot ? await slots.acquire(signal) : slots.takeNow();
        reportWait(session, turnSlot, slot);
        await options.memory.make();
        return await prepared.openThread(session, slot);
    };

    const park = async (launch: RuntimeLaunch, launchKey: string, thread: Thread) => {
        if (thread.alive && residentBytes(thread.pid) > options.largestWarmBytes) {
            await thread.close();
        } else if (thread.alive) {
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
    };

    const openSession = async (
        launch: RuntimeLaunch,
        prepared: PooledLaunch<Thread>,
        session: OpenSessionOptions
    ) => {
        session.signal?.throwIfAborted();
        if (launch.parent) {
            const parent = running.get(launch.parent.agentId);
            if (!parent) {
                throw new Error('The Agent that started this subagent is no longer running.');
            }
            return await prepared.openSubagent(parent);
        }
        const turnSlot =
            launch.policy?.kind === 'task' ? await taskTurns.acquire(session.signal) : null;
        const leave = () => {
            running.delete(launch.agentId);
            turnSlot?.release();
        };
        const thread = await openThread(launch.agentId, prepared, session, turnSlot).catch(
            (error: unknown) => {
                turnSlot?.release();
                throw error;
            }
        );
        thread.owner = idleCompactionOwner(launch);
        running.set(launch.agentId, thread);
        return prepared.session({
            close() {
                leave();
                return thread.close();
            },
            isResume: session.resumeFrom !== undefined,
            isStored: session.resumeFrom !== undefined || session.history !== undefined,
            park() {
                leave();
                return park(launch, prepared.launchKey, thread);
            },
            thread,
        });
    };

    const factory: RuntimeDriverFactory = (launch) => {
        const prepared = options.prepare(launch);
        return {
            bootstrapFingerprint: () => Promise.resolve(prepared.fingerprint),
            harness: options.harness,
            openSession: (session) => openSession(launch, prepared, session),
        };
    };

    return {
        async close() {
            clearInterval(expiry);
            await closeAll([...pool.drain(), ...running.values()]);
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

export function digest(text: string) {
    return createHash('sha256').update(text).digest('hex');
}

function residentBytes(pid: number) {
    try {
        const kilobytes =
            process.platform === 'linux'
                ? /^VmRSS:\s+(\d+)/mu.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1]
                : spawnSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).stdout;
        return Number(kilobytes ?? 0) * 1024;
    } catch {
        return 0;
    }
}

function reportWait({ onSlotWait }: OpenSessionOptions, ...slots: (ProcessSlot | null)[]) {
    const waits = slots.flatMap((slot) => slot?.waitedMs ?? []);
    if (waits.length > 0) {
        onSlotWait?.(waits.reduce((sum, ms) => sum + ms, 0));
    }
}
