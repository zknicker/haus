import type { HarnessContext } from '../turn/context-snapshot.ts';
import type { RuntimeLaunch, RuntimeSession, SteerResult } from '../turn/runtime-driver.ts';
import type { CodexProcess } from './codex-process.ts';
import { CodexTurn } from './codex-turn.ts';

export function codexSession(deps: {
    close(): Promise<unknown>;
    context: HarnessContext;
    isResume: boolean;
    launch: RuntimeLaunch;
    park(): void;
    process: CodexProcess;
    threadId: string;
}) {
    const { launch, process, threadId } = deps;
    let turn: CodexTurn | null = null;
    let stored = deps.isResume;
    const session: RuntimeSession = {
        contextUsage: () => Promise.resolve(deps.context),
        async destroy() {
            await deps.close();
        },
        async detach() {
            await turn?.settle();
            deps.park();
            return threadId;
        },
        isResume: deps.isResume,
        get isStored() {
            return stored;
        },
        sessionId: threadId,
        async startTurn({ prompt, signal }) {
            if (turn && !turn.isSettled) {
                throw new Error('A Codex turn is already running.');
            }
            const next = await CodexTurn.start(
                {
                    effort: launch.reasoningEffort,
                    isNewAnswer: process.isNewAnswer,
                    lostSignIn: process.lostSignIn,
                    modelId: launch.modelId,
                    rpc: process.rpc,
                    signal,
                    threadId,
                    tools: launch.tools,
                },
                prompt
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
