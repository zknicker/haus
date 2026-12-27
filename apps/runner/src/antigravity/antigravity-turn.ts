import type { RunnerModelConnection } from '@haus/api';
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
import type { AcpUpdate } from './acp-client.ts';
import { AntigravityDone } from './antigravity-done.ts';
import { AntigravityEvents } from './antigravity-events.ts';
import { refusedTool } from './antigravity-failure.ts';
import { isHausTool, isSearch } from './antigravity-home.ts';
import { type AntigravityMessage, texts } from './antigravity-messages.ts';
import { cutRequestText, hasStanding, openingText, restatedText } from './antigravity-prompt.ts';
import { AntigravityPrompts } from './antigravity-prompts.ts';
import { keepsNotes } from './antigravity-summary.ts';
import type { AntigravityThread } from './antigravity-thread.ts';
import { withinAntigravityLimit } from './antigravity-tool-limit.ts';
import { runAntigravityTool } from './antigravity-tools.ts';

const cancelGraceMs = 5000;
const delivered: SteerResult = { delivered: true };
const idle: SteerResult = { delivered: false, reason: 'idle' };

export class AntigravityTurn {
    readonly events = new EventQueue<TurnEvent>();
    private readonly done = new AntigravityDone();
    private readonly items: AntigravityEvents;
    private readonly ofTurn: AntigravityMessage[] = [];
    private readonly prompts: AntigravityPrompts;
    private readonly settled = Promise.withResolvers<void>();
    private readonly steers = new Set<string>();
    private readonly tools = new AbortController();
    private aborting = false;
    private finished = false;
    private hasCompacted = false;
    private hasGoneOn = false;
    private losesNotes = false;
    private losesStanding = false;
    private mustRestate = false;
    private refused: string | null = null;
    private stopListening: () => void = () => undefined;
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
        this.prompts = new AntigravityPrompts({
            answered: (stopReason) => this.answered(stopReason),
            client: deps.thread.client,
            failed: (error) => this.fail(error),
            threadId: deps.thread.threadId,
        });
    }

    private get client() {
        return this.deps.thread.client;
    }

    private get cut() {
        return this.deps.thread.messages.cutDuring(this.ofTurn);
    }

    get isSettled() {
        return this.finished;
    }

    settle() {
        return this.settled.promise;
    }

    unconsumedSteers() {
        const { unsent } = this.prompts;
        return this.aborting && this.client.alive
            ? unsent.filter((text) => this.steers.has(text))
            : [...this.steers];
    }

    begin() {
        const { signal } = this.request;
        if (signal.aborted) {
            this.aborting = true;
            this.close({ type: 'abort' });
            return;
        }
        this.stopListening = this.client.listen(this.deps.thread.threadId, {
            allows: (toolName, toolCallId) => this.allows(toolName, toolCallId),
            call: (call) => this.call(call),
            update: (update) => this.receive(update),
        });
        void this.client.exited.then((error) => this.fail(error));
        signal.addEventListener('abort', this.onAbort, { once: true });
        const { messages } = this.deps.thread;
        const earlier = messages.cut;
        const text = openingText(this.request, texts(earlier));
        messages.gaveBack(earlier);
        this.received(this.request.prompt);
        void this.prompts.add(text);
    }

    async steer(text: string) {
        if (this.finished || this.aborting) {
            return idle;
        }
        this.steers.add(text);
        this.received(text);
        await this.prompts.add(text, () => this.steers.delete(text));
        return delivered;
    }

    private received(text: string) {
        this.ofTurn.push(this.deps.thread.messages.add(text));
    }

    private allows(toolName: string, toolCallId: string) {
        const isAllowed =
            isHausTool(toolName) || (isSearch(toolName) && this.deps.connection.webSearch);
        if (!isAllowed) {
            this.refused = toolName;
        }
        this.prompts.permissionAnswered(toolCallId);
        return isAllowed;
    }

    private receive(update: AcpUpdate) {
        if (this.finished || this.aborting) {
            return;
        }
        this.emit(this.items.of(update));
        this.prompts.updated(update);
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
            const limited = withinAntigravityLimit(outcome);
            this.done.ran(call.name, journaledInput(call.name, call.args), limited);
            this.events.push({
                ...facts,
                ...(outcome.invocation ? { invocation: outcome.invocation } : {}),
                ...(outcome.isError ? { isError: true } : {}),
                output: toolOutputOf(outcome.content),
                type: 'tool-result',
            });
            return limited;
        } catch (error) {
            this.events.push({ ...facts, error, type: 'tool-error' });
            throw error;
        }
    }

    private answered(stopReason: string) {
        const { isDone } = this.prompts;
        this.items.promptAnswered();
        if (this.finished) {
            return;
        }
        if (this.aborting) {
            this.close({ type: 'abort' });
            return;
        }
        if (!isDone) {
            this.items.steered();
        } else if (stopReason === 'end_turn' || this.refused) {
            this.emit(this.items.finish());
        }
        if (this.refused) {
            this.fail(refusedTool(this.refused));
        } else if (stopReason !== 'end_turn') {
            this.fail(new Error(`Gemini stopped before it finished: ${stopReason}.`));
        } else if (isDone && this.missedWords()) {
            this.goOn();
        } else if (isDone) {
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
                this.hasCompacted = true;
            }
        }
    }

    private readSummary() {
        const summary = this.hasCompacted ? this.deps.thread.messages.compactedInTurn() : null;
        this.hasCompacted = false;
        if (summary !== null) {
            this.mustRestate = true;
            this.losesNotes = !keepsNotes(summary);
            this.losesStanding = !hasStanding(summary, this.request.context);
        }
    }

    private missedWords() {
        this.readSummary();
        return this.mustRestate && !this.hasGoneOn && this.cut.ofTurn.length > 0;
    }

    private goOn() {
        const { all, earlier } = this.cut;
        this.hasGoneOn = true;
        this.mustRestate = false;
        const text = cutRequestText({
            context: this.request.context,
            done: this.done.lines,
            earlier,
            ofTurn: texts(this.ofTurn),
        });
        this.deps.thread.messages.gaveBack(all);
        void this.prompts.add(text);
    }

    private async restate() {
        this.readSummary();
        if (!this.mustRestate) {
            return;
        }
        this.mustRestate = false;
        const { all, earlier, ofTurn } = this.cut;
        const context = this.losesStanding ? this.request.context : undefined;
        const text = restatedText({
            context,
            done: this.losesNotes ? this.done.lines : [],
            earlier,
            ofTurn,
        });
        if (text !== null && (await this.prompts.add(text))) {
            this.deps.thread.messages.gaveBack(all);
        }
    }

    private readonly onAbort = () => {
        const { client } = this;
        this.aborting = true;
        this.prompts.close();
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
        this.readSummary();
        this.stopListening();
        this.prompts.close();
        this.events.push(last);
        this.events.end();
        this.tools.abort();
        this.request.signal.removeEventListener('abort', this.onAbort);
        this.settled.resolve();
    }
}
