import type { RunnerModelConnection } from '@haus/api';
import * as z from 'zod';
import type { CodexToolCall } from '../codex/codex-tools.ts';
import type { RunTools } from '../run-context.ts';
import { journaledInput, toolOutputOf } from '../tools/tool-journal.ts';
import { EventQueue } from '../turn/event-queue.ts';
import type { SteerResult, TurnRequest } from '../turn/runtime-driver.ts';
import {
    addTokenUsage,
    compactionToolName,
    isFatalTurnEvent,
    type RuntimeTokenUsage,
    type TurnEvent,
} from '../turn/turn-event.ts';
import { ProviderFailureError } from '../turn/turn-failure.ts';
import type { AcpUpdate } from './acp-client.ts';
import { AntigravityDone } from './antigravity-done.ts';
import { AntigravityEvents } from './antigravity-events.ts';
import { isHausTool, isSearch } from './antigravity-home.ts';
import { cutRequestText, openingText, promptParts, restatedText } from './antigravity-prompt.ts';
import type { AntigravityThread } from './antigravity-thread.ts';
import { withinAntigravityLimit } from './antigravity-tool-limit.ts';
import { runAntigravityTool } from './antigravity-tools.ts';

const cancelGraceMs = 5000;
const delivered: SteerResult = { delivered: true };
const idle: SteerResult = { delivered: false, reason: 'idle' };
const promptResult = z.object({ stopReason: z.string() });

interface SubmitOptions {
    readonly consumed?: () => void;
    readonly isOfTurn: boolean;
}

export class AntigravityTurn {
    readonly events = new EventQueue<TurnEvent>();
    private readonly done = new AntigravityDone();
    private readonly items: AntigravityEvents;
    private readonly ofTurn: string[] = [];
    private readonly settled = Promise.withResolvers<void>();
    private readonly steers = new Set<string>();
    private readonly tools = new AbortController();
    private aborting = false;
    private finished = false;
    private hasGoneOn = false;
    private latest: Promise<void> = Promise.resolve();
    private mustRestate = false;
    private refused: string | null = null;
    private stopListening: () => void = () => undefined;
    private unanswered = 0;
    private usage: RuntimeTokenUsage | null = null;

    constructor(
        private readonly deps: {
            readonly connection: RunnerModelConnection;
            readonly thread: AntigravityThread;
            readonly tools: RunTools;
        },
        private readonly request: TurnRequest
    ) {
        this.items = new AntigravityEvents(
            deps.thread.contextTokens,
            deps.thread.compactAtTokens,
            deps.connection
        );
    }

    private get client() {
        return this.deps.thread.client;
    }

    get isSettled() {
        return this.finished;
    }

    settle() {
        return this.settled.promise;
    }

    unconsumedSteers() {
        return this.aborting && this.client.alive ? [] : [...this.steers];
    }

    begin() {
        const { signal } = this.request;
        if (signal.aborted) {
            this.aborting = true;
            this.close({ type: 'abort' });
            return;
        }
        this.stopListening = this.client.listen(this.deps.thread.threadId, {
            allows: (toolName) => this.allows(toolName),
            call: (call) => this.call(call),
            update: (update) => this.receive(update),
        });
        void this.client.exited.then((error) => this.fail(error));
        signal.addEventListener('abort', this.onAbort, { once: true });
        const { messages } = this.deps.thread;
        const earlier = messages.take();
        messages.beginTurn();
        this.receivedMessage(this.request.prompt);
        this.latest = this.submit(openingText(this.request, earlier), { isOfTurn: true });
    }

    async steer(text: string) {
        if (this.finished || this.aborting) {
            return idle;
        }
        this.steers.add(text);
        this.receivedMessage(text);
        await this.add(text, { consumed: () => this.steers.delete(text), isOfTurn: true });
        return delivered;
    }

    private receivedMessage(text: string) {
        this.ofTurn.push(text);
        this.deps.thread.messages.add(text);
    }

    private async add(text: string, options: SubmitOptions) {
        const placed = this.latest;
        this.latest = this.submit(text, options);
        await Promise.race([placed, this.settled.promise]);
    }

    private allows(toolName: string) {
        const isAllowed =
            isHausTool(toolName) || (isSearch(toolName) && this.deps.connection.webSearch);
        if (!isAllowed) {
            this.refused = toolName;
        }
        return isAllowed;
    }

    private receive(update: AcpUpdate) {
        if (this.finished || this.aborting) {
            return;
        }
        this.emit(this.items.of(update));
    }

    private async call(call: CodexToolCall) {
        const facts = { toolCallId: call.callId, toolName: call.name };
        this.events.push({
            ...facts,
            input: journaledInput(call.name, call.args),
            type: 'tool-call',
        });
        try {
            await this.restate();
            const outcome = await runAntigravityTool(this.deps.tools, {
                ...call,
                signal: AbortSignal.any([call.signal, this.tools.signal]),
            });
            this.done.ran(call.name, journaledInput(call.name, call.args), outcome.isError);
            this.events.push({
                ...facts,
                ...(outcome.invocation ? { invocation: outcome.invocation } : {}),
                ...(outcome.isError ? { isError: true } : {}),
                output: toolOutputOf(outcome.content),
                type: 'tool-result',
            });
            return withinAntigravityLimit(outcome);
        } catch (error) {
            this.events.push({ ...facts, error, type: 'tool-error' });
            throw error;
        }
    }

    private async submit(text: string, { consumed, isOfTurn }: SubmitOptions) {
        this.unanswered += 1;
        this.deps.thread.messages.sending(text, { isOfTurn });
        try {
            const answer = await this.client.request('session/prompt', {
                prompt: promptParts(text),
                sessionId: this.deps.thread.threadId,
            });
            const { stopReason } = promptResult.parse(answer);
            consumed?.();
            this.answered(stopReason);
        } catch (error) {
            this.fail(error);
        }
    }

    private answered(stopReason: string) {
        this.unanswered -= 1;
        this.items.promptAnswered();
        if (this.finished) {
            return;
        }
        if (this.aborting) {
            this.close({ type: 'abort' });
            return;
        }
        if (this.unanswered > 0) {
            this.items.steered();
        } else if (stopReason === 'end_turn' || this.refused) {
            this.emit(this.items.finish());
        }
        if (this.refused) {
            this.fail(refusedTool(this.refused));
        } else if (stopReason !== 'end_turn') {
            this.fail(new Error(`Gemini stopped before it finished: ${stopReason}.`));
        } else if (this.unanswered === 0 && this.missedWords()) {
            this.goOn();
        } else if (this.unanswered === 0) {
            this.close({ claudePlanUsage: null, type: 'turn-finish', usage: this.usage });
        }
    }

    private emit(events: readonly TurnEvent[]) {
        for (const event of events) {
            if (isFatalTurnEvent(event)) {
                this.close(event);
                return;
            }
            if (event.type === 'step-finish') {
                this.usage = addTokenUsage(this.usage, event.usage);
                this.deps.thread.sampled(event.contextTokens ?? 0);
            }
            if (event.type === 'text-delta') {
                this.done.wrote(event.text);
            }
            this.events.push(event);
            if (event.type === 'tool-result' && event.toolName === compactionToolName) {
                this.mustRestate = true;
                this.deps.thread.messages.compacted();
            }
        }
    }

    private missedWords() {
        return this.mustRestate && !this.hasGoneOn && this.deps.thread.messages.cutsTurn();
    }

    private goOn() {
        const { ofTurn } = this;
        const received = this.deps.thread.messages.take();
        this.hasGoneOn = true;
        this.mustRestate = false;
        const text = cutRequestText({
            context: this.request.context,
            done: this.done.lines,
            earlier: received.slice(0, Math.max(0, received.length - ofTurn.length)),
            ofTurn,
        });
        this.latest = this.submit(text, { isOfTurn: false });
    }

    private async restate() {
        if (this.mustRestate) {
            this.mustRestate = false;
            const received = this.deps.thread.messages.take();
            await this.add(restatedText(this.request.context, received), { isOfTurn: false });
        }
    }

    private readonly onAbort = () => {
        const { client } = this;
        this.aborting = true;
        this.tools.abort();
        const killAfter = setTimeout(() => void client.close(), cancelGraceMs);
        void this.settled.promise.then(() => clearTimeout(killAfter));
        client.notify('session/cancel', { sessionId: this.deps.thread.threadId });
    };

    private fail(error: unknown) {
        this.close(this.aborting ? { type: 'abort' } : { error, type: 'error' });
    }

    private close(last: TurnEvent) {
        if (this.finished) {
            return;
        }
        this.finished = true;
        this.stopListening();
        this.events.push(last);
        this.events.end();
        this.tools.abort();
        this.request.signal.removeEventListener('abort', this.onAbort);
        this.settled.resolve();
    }
}

function refusedTool(name: string) {
    return new ProviderFailureError(`Gemini asked for ${name}, a tool Haus does not allow.`, {
        failureCode: 'provider-error',
        failureKind: 'unknown',
    });
}
