import { toolDescriptionsFor } from '../tools/tool-descriptions.ts';
import { estimateTokens } from '../turn/context-snapshot.ts';
import { ProcessSlots } from '../turn/process-slots.ts';
import type {
    OpenSessionOptions,
    RuntimeDriverFactory,
    RuntimeLaunch,
} from '../turn/runtime-driver.ts';
import { WarmPool, warmIdleMs } from '../turn/warm-pool.ts';
import type { CodexSettings } from './codex-home.ts';
import {
    type CodexProcess,
    digest,
    openCodexProcess,
    resumeThread,
    startThread,
} from './codex-process.ts';
import { codexSession } from './codex-session.ts';
import type { CodexSignIn } from './codex-sign-in.ts';
import { type CodexToolSpecs, codexToolSpecs } from './codex-tools.ts';

const expiryIntervalMs = 60_000;

export function createCodexHarness(options: {
    log: (line: string) => void;
    maxCodex: number;
    maxWarm: number;
    settings?: CodexSettings;
    signIn: (launch: RuntimeLaunch) => CodexSignIn;
}) {
    const pool = new WarmPool<CodexProcess>({ idleMs: warmIdleMs, maxWarm: options.maxWarm });
    const running = new Map<string, CodexProcess>();
    const closeAll = (processes: readonly CodexProcess[]) =>
        Promise.all(processes.map((process) => process.rpc.close()));
    const slots = new ProcessSlots({
        evict: () => void closeAll(pool.evictOldest((process) => process.rpc.alive)),
        limit: options.maxCodex,
    });
    const expiry = setInterval(() => void closeAll(pool.expire(Date.now())), expiryIntervalMs);
    expiry.unref();

    const openProcess = async (launch: RuntimeLaunch, session: OpenSessionOptions) => {
        const slot = await slots.acquire(session.signal);
        if (slot.waitedMs !== null) {
            session.onSlotWait?.(slot.waitedMs);
        }
        return await openCodexProcess({
            launch,
            log: options.log,
            settings: options.settings ?? {},
            signal: session.signal,
            signIn: options.signIn(launch),
            slot,
        });
    };

    const openThread = async (
        launch: RuntimeLaunch,
        launchKey: string,
        tools: CodexToolSpecs,
        session: OpenSessionOptions
    ) => {
        const { resumeFrom } = session;
        const claim = resumeFrom
            ? pool.claim(launch.agentId, { launchKey, nativeSessionId: resumeFrom }, Date.now())
            : { closing: pool.take(launch.agentId), process: undefined };
        await closeAll(claim.closing);
        if (resumeFrom && claim.process?.rpc.alive) {
            return { process: claim.process, threadId: resumeFrom };
        }
        const process = await openProcess(launch, session);
        try {
            const threadId = await process.rpc.opening(session.signal, () =>
                resumeFrom
                    ? resumeThread(process, launch, resumeFrom)
                    : startThread(process, launch, { ephemeral: false, tools })
            );
            return { process, threadId };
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
        const process = running.get(parentAgentId);
        if (!process) {
            throw new Error('The Task that started this subagent is no longer running.');
        }
        const threadId = await startThread(process, launch, { ephemeral: true, tools });
        const leave = () =>
            process.rpc.alive
                ? process.rpc.request('thread/unsubscribe', { threadId })
                : Promise.resolve();
        return codexSession({
            close: leave,
            context: contextOf(process, tools),
            isResume: false,
            launch,
            park: () => void leave(),
            process,
            threadId,
        });
    };

    const factory: RuntimeDriverFactory = (launch) => {
        const tools = codexToolSpecs(toolDescriptionsFor(launch.policy));
        const fingerprint = digest(JSON.stringify(tools));
        const launchKey = digest(
            JSON.stringify([
                launch.modelId,
                launch.instructions,
                launch.connection.id,
                launch.connection.webSearch,
                accountOf(launch),
            ])
        );
        return {
            bootstrapFingerprint: () => Promise.resolve(fingerprint),
            harness: 'codex-app-server',
            async openSession(session) {
                session.signal?.throwIfAborted();
                if (launch.parentAgentId) {
                    return await openSubagent(launch, launch.parentAgentId, tools);
                }
                const { process, threadId } = await openThread(launch, launchKey, tools, session);
                running.set(launch.agentId, process);
                return codexSession({
                    close() {
                        running.delete(launch.agentId);
                        return process.rpc.close();
                    },
                    context: contextOf(process, tools),
                    isResume: session.resumeFrom !== undefined,
                    launch,
                    park() {
                        running.delete(launch.agentId);
                        if (process.rpc.alive) {
                            void closeAll(
                                pool.park(
                                    launch.agentId,
                                    { launchKey, nativeSessionId: threadId },
                                    process,
                                    Date.now(),
                                    launch.policy?.warmIdleMs
                                )
                            );
                            slots.parked();
                        }
                    },
                    process,
                    threadId,
                });
            },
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
    };
}

function contextOf(process: CodexProcess, tools: CodexToolSpecs) {
    return {
        ...process.context,
        kind: 'window' as const,
        toolTokens: estimateTokens(JSON.stringify(tools)),
    };
}

function accountOf({ connection: { credential } }: RuntimeLaunch) {
    switch (credential.kind) {
        case 'oauth':
            return credential.credential.accountId;
        case 'api-key':
            return credential.key;
        default:
            throw new Error('Codex needs a ChatGPT sign-in or an OpenAI API key.');
    }
}
