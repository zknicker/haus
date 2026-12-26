import type { RuntimeLaunch, RuntimeSession, SteerResult } from '../turn/runtime-driver.ts';
import type { AntigravityThread } from './antigravity-thread.ts';
import { AntigravityTurn } from './antigravity-turn.ts';

export function antigravitySession(deps: {
    close(): Promise<unknown>;
    isResume: boolean;
    isStored: boolean;
    launch: RuntimeLaunch;
    park(): Promise<unknown>;
    thread: AntigravityThread;
}) {
    const { launch, thread } = deps;
    const { threadId } = thread;
    let turn: AntigravityTurn | null = null;
    let stored = deps.isStored;
    const session: RuntimeSession = {
        contextUsage: () => thread.contextUsage(),
        async destroy() {
            await deps.close();
        },
        async detach() {
            await turn?.settle();
            await deps.park();
            return threadId;
        },
        isResume: deps.isResume,
        get isStored() {
            return stored;
        },
        sessionId: threadId,
        async startTurn(request) {
            if (turn && !turn.isSettled) {
                throw new Error('A Gemini turn is already running.');
            }
            await thread.think(launch.reasoningEffort);
            const next = new AntigravityTurn(
                { connection: launch.connection, thread, tools: launch.tools },
                request
            );
            turn = next;
            next.begin();
            stored = true;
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
        steersDuringCalls: true,
        async stop() {
            await turn?.settle();
            await deps.close();
            return threadId;
        },
    };
    return session;
}
