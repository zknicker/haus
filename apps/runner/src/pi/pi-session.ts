import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context';
import type { Models } from '@earendil-works/pi-ai';
import {
    createRegistry,
    defineExtension,
    Harness,
    type HarnessSettings,
    LiveDoc,
    ROOT_CONVERSATION_ID,
    type Report,
} from '@earendil-works/pi-durable';
import type { RunnerToolDescriptions } from '@haus/agent-prompt';
import type { HarnessContext } from '../turn/context-snapshot.ts';
import { RuntimeResumeRejectedError } from '../turn/resume-rejected.ts';
import { type RuntimeSession, type SteerResult, turnText } from '../turn/runtime-driver.ts';
import { HostedSearchLog, withHostedSearch } from './pi-hosted-search.ts';
import type { PiToolFamily } from './pi-models.ts';
import { hausSection } from './pi-prompt.ts';
import { openPiStorage } from './pi-storage.ts';
import { PiToolBinding, piTools } from './pi-tools.ts';
import { PiTurn } from './pi-turn.ts';
import type { WebSearchRoute } from './pi-web-search.ts';

const context = BACKGROUND_CONTEXT;

export const piSettings = {
    progress: { partialIntervalMs: 50 },
    stream: { transport: 'auto' },
} as const satisfies HarnessSettings;

export type PiSessionHandle = Awaited<ReturnType<typeof openPiSessionHandle>>;

export async function openPiSessionHandle(input: {
    agentDir: string;
    descriptions: RunnerToolDescriptions;
    family: PiToolFamily;
    launchKey: string;
    log: (line: string) => void;
    models: Models;
    nativeSessionId: string;
    resume: boolean;
    search: WebSearchRoute;
}) {
    const storage = await openPiStorage(input.agentDir, {
        nativeSessionId: input.nativeSessionId,
        resume: input.resume,
    });
    const binding = new PiToolBinding();
    const searches = new HostedSearchLog();
    const prompt = { instructions: '' };
    const registry = createRegistry();
    registry.install(
        defineExtension({
            name: 'haus',
            sections: [hausSection(() => prompt.instructions)],
            tools: piTools(input.family, input.search, binding, input.descriptions),
        })
    );
    const harness = await Harness.open(
        storage,
        {
            identity: { attribution: null },
            models:
                input.search === 'hosted' ? withHostedSearch(input.models, searches) : input.models,
            onReport: (report) => input.log(reportLine(input.nativeSessionId, report)),
            registry,
            settings: piSettings,
        },
        context
    );
    let alive = true;
    harness.closed.then(() => {
        alive = false;
    });
    let closing: Promise<void> | null = null;
    const close = () => {
        closing ??= harness.close(context);
        return closing;
    };
    try {
        if (input.resume && !(await harness.conversation(ROOT_CONVERSATION_ID, context))) {
            throw new RuntimeResumeRejectedError(
                'pi-durable',
                'invalid-state',
                `The Pi session store ${input.nativeSessionId} has no conversation.`
            );
        }
        const root = await harness.root(context);
        if ((await harness.snapshot(LiveDoc, root.id, context))?.run) {
            await root.abort(context);
        }
        return {
            get alive() {
                return alive && closing === null;
            },
            binding,
            close,
            harness,
            launchKey: input.launchKey,
            prompt,
            root,
            searches,
            sessionId: input.nativeSessionId,
        };
    } catch (error) {
        await close();
        throw error;
    }
}

export function piSession(deps: {
    context: HarnessContext;
    handle: PiSessionHandle;
    isResume: boolean;
    newId: () => string;
    park(handle: PiSessionHandle): void;
}) {
    const { handle } = deps;
    let turn: PiTurn | null = null;
    let stored = deps.isResume;
    let released = false;
    const idle = async () => {
        await turn?.settle();
        turn = null;
    };
    const release = () => {
        released = true;
        handle.binding.bind(null, null);
    };
    const session: RuntimeSession = {
        contextUsage() {
            return Promise.resolve(deps.context);
        },
        async destroy() {
            release();
            await handle.close();
        },
        async detach() {
            await idle();
            release();
            if (handle.alive) {
                deps.park(handle);
            }
            return handle.sessionId;
        },
        isResume: deps.isResume,
        get isStored() {
            return stored;
        },
        sessionId: handle.sessionId,
        async startTurn({ signal, ...request }) {
            if (released) {
                throw new Error('The Pi session is parked.');
            }
            if (turn && !turn.isSettled) {
                throw new Error('A Pi turn is already running.');
            }
            const next = await PiTurn.start(
                {
                    harness: handle.harness,
                    invocations: handle.binding.invocations,
                    newId: deps.newId,
                    root: handle.root,
                    searches: handle.searches,
                    signal,
                },
                turnText(request)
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
            if (!turn || turn.isSettled) {
                const idleResult: SteerResult = { delivered: false, reason: 'idle' };
                return Promise.resolve(idleResult);
            }
            return turn.steer(text);
        },
        async stop() {
            await idle();
            release();
            await handle.close();
            return handle.sessionId;
        },
    };
    return session;
}

function reportLine(sessionId: string, report: Report) {
    const error = report.error instanceof Error ? report.error.message : String(report.error);
    return `Pi session ${sessionId} reported ${report.kind}: ${error}`;
}
