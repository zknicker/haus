import type { RuntimeLaunch, RuntimeSession, SteerResult } from '../turn/runtime-driver.ts';
import type { CodexThread } from './codex-thread.ts';
import { CodexTurn } from './codex-turn.ts';

export function codexSession(deps: {
    close(): Promise<unknown>;
    isResume: boolean;
    isStored: boolean;
    launch: RuntimeLaunch;
    park(): Promise<unknown>;
    thread: CodexThread;
}) {
    const { launch, thread } = deps;
    const { threadId } = thread;
    let turn: CodexTurn | null = null;
    let stored = deps.isStored;
    const session: RuntimeSession = {
        contextUsage: () => thread.contextUsage(),
        async destroy() {
            await deps.close();
        },
        async detach() {
            await turn?.settle();
            try {
                if (thread.contextTokens !== null) {
                    await thread.account?.keep();
                }
            } finally {
                await deps.park();
            }
            return threadId;
        },
        isResume: deps.isResume,
        get isStored() {
            return stored;
        },
        sessionId: threadId,
        async startTurn({ signal, ...request }) {
            if (turn && !turn.isSettled) {
                throw new Error('A Codex turn is already running.');
            }
            const next = await CodexTurn.start(
                {
                    effort: launch.reasoningEffort,
                    modelId: launch.modelId,
                    signal,
                    thread,
                    tools: launch.tools,
                },
                request
            );
            turn = next;
            stored ||= next.isSubmitted;
            return {
                events: next.events,
                settle: () => next.settle(),
                unconsumedSteers: () => next.unconsumedSteers(),
            };
        },
        steer(text) {
            const none: SteerResult = { delivered: false, reason: 'idle' };
            return turn ? turn.steer(text) : Promise.resolve(none);
        },
        async stop() {
            await turn?.settle();
            await deps.close();
            return threadId;
        },
    };
    return session;
}
