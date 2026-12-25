import type { AgentReasoningEffort } from '@haus/api';
import type { RunTools } from '../run-context.ts';
import { journaledInput, toolOutputOf } from '../tools/tool-journal.ts';
import { EventQueue } from '../turn/event-queue.ts';
import type { SteerResult, TurnRequest } from '../turn/runtime-driver.ts';
import { addTokenUsage, type RuntimeTokenUsage, type TurnEvent } from '../turn/turn-event.ts';
import { CodexAnswers } from './codex-answers.ts';
import { codexContext } from './codex-context.ts';
import { CodexItemEvents, codexTokenUsage } from './codex-events.ts';
import { CodexFailures, outgrewContext, refusesAccess } from './codex-failure.ts';
import {
    type CodexError,
    codexErrorParams,
    codexItemParams,
    codexTurnCompletedParams,
    codexTurnResult,
    codexUsageParams,
} from './codex-messages.ts';
import { CodexSteers } from './codex-steers.ts';
import type { CodexThread } from './codex-thread.ts';
import { type CodexToolCall, runCodexTool } from './codex-tools.ts';

const interruptGraceMs = 5000;
const defaultEffort = 'medium';

type CodexTurnRequest = Pick<TurnRequest, 'context' | 'prompt'>;

interface CodexTurnDeps {
    readonly effort: AgentReasoningEffort;
    readonly modelId: string;
    readonly signal: AbortSignal;
    readonly thread: CodexThread;
    readonly tools: RunTools;
}

export class CodexTurn {
    readonly events = new EventQueue<TurnEvent>();
    private readonly failures = new CodexFailures((failed) => this.fail(failed));
    private readonly items: CodexItemEvents;
    private readonly settled = Promise.withResolvers<void>();
    private readonly steers = new CodexSteers();
    private readonly tools = new AbortController();
    private readonly answers: CodexAnswers;
    private aborting = false;
    private context: CodexTurnRequest['context'];
    private finished = false;
    private outgrew = false;
    private stopListening: () => void = () => undefined;
    private turnId: string | null = null;
    private usage: RuntimeTokenUsage | null = null;
    isSubmitted = false;

    private constructor(private readonly deps: CodexTurnDeps) {
        this.answers = new CodexAnswers(deps.thread.contextTokens);
        this.items = new CodexItemEvents(this.answers);
    }

    static async start(deps: CodexTurnDeps, request: CodexTurnRequest) {
        const turn = new CodexTurn(deps);
        await turn.begin(request);
        return turn;
    }

    private get rpc() {
        return this.deps.thread.process.rpc;
    }

    get isSettled() {
        return this.finished;
    }

    settle() {
        return this.settled.promise;
    }

    unconsumedSteers() {
        return this.steers.unconsumed();
    }

    async steer(text: string) {
        if (this.finished || !this.turnId) {
            return idle;
        }
        const { id, placed } = this.steers.add(text);
        try {
            await this.rpc.request('turn/steer', {
                clientUserMessageId: id,
                expectedTurnId: this.turnId,
                input: [textInput(text)],
                threadId: this.deps.thread.threadId,
            });
        } catch (error) {
            this.steers.refused(id);
            return this.finished ? idle : refused(error);
        }
        return (await placed) ? delivered : idle;
    }

    private async begin({ context, prompt }: CodexTurnRequest) {
        const { signal, thread } = this.deps;
        const { rpc } = this;
        if (signal.aborted) {
            this.aborting = true;
            this.finish();
            return;
        }
        this.stopListening = rpc.listen(thread.threadId, {
            call: (call) => this.call(call),
            notification: (method, params) => this.receive(method, params),
        });
        void rpc.exited.then((error) => this.fail({ error, type: 'error' }));
        signal.addEventListener('abort', this.onAbort, { once: true });
        this.context = context;
        await this.submit([textInput(prompt)]);
    }

    private async submit(input: readonly ReturnType<typeof textInput>[]) {
        const { effort, modelId, thread } = this.deps;
        const { context } = this;
        try {
            const { turn } = codexTurnResult.parse(
                await this.rpc.request('turn/start', {
                    ...(context ? { additionalContext: codexContext(context) } : {}),
                    effort: effort === 'default' ? defaultEffort : effort,
                    input,
                    model: modelId,
                    summary: 'auto',
                    threadId: thread.threadId,
                })
            );
            this.turnId = turn.id;
            this.isSubmitted = true;
            if (this.aborting) {
                this.interrupt();
            }
        } catch (error) {
            this.fail({ error, type: 'error' });
        }
    }

    private readonly onAbort = () => {
        this.aborting = true;
        this.tools.abort();
        if (this.turnId) {
            this.interrupt();
        }
    };

    private interrupt() {
        const { rpc } = this;
        const { threadId } = this.deps.thread;
        const killAfter = setTimeout(() => void rpc.close(), interruptGraceMs);
        this.settled.promise.then(() => clearTimeout(killAfter));
        rpc.request('turn/interrupt', { threadId, turnId: this.turnId }).catch(() => undefined);
    }

    private async call({ signal, ...call }: CodexToolCall) {
        const facts = { toolCallId: call.callId, toolName: call.name };
        this.events.push({
            ...facts,
            input: journaledInput(call.name, call.args),
            type: 'tool-call',
        });
        try {
            const outcome = await runCodexTool(this.deps.tools, {
                ...call,
                signal: AbortSignal.any([signal, this.tools.signal]),
            });
            this.events.push({
                ...facts,
                ...(outcome.invocation ? { invocation: outcome.invocation } : {}),
                ...(outcome.isError ? { isError: true } : {}),
                output: toolOutputOf(outcome.content),
                type: 'tool-result',
            });
            return outcome;
        } catch (error) {
            this.events.push({ ...facts, error, type: 'tool-error' });
            throw error;
        }
    }

    private receive(method: string, params: unknown) {
        switch (method) {
            case 'turn/started':
                this.turnId ??= codexTurnResult.parse(params).turn.id;
                return;
            case 'thread/tokenUsage/updated': {
                const { tokenUsage, turnId } = codexUsageParams.parse(params);
                if (turnId !== this.turnId || !this.answers.countsAnother(tokenUsage)) {
                    return;
                }
                this.failures.recovered();
                return this.step(codexTokenUsage(tokenUsage.last));
            }
            case 'error': {
                const { error, willRetry } = codexErrorParams.parse(params);
                const lostSignIn = this.deps.thread.process.lostSignIn();
                if (willRetry && !lostSignIn && !refusesAccess(error.codexErrorInfo)) {
                    this.failures.retrying(error, this.answers.isCompacting);
                    return this.events.push(...this.items.retrying(), {
                        nativeType: method,
                        type: 'progress',
                    });
                }
                if (this.canCompact(error)) {
                    return this.events.push({ nativeType: method, type: 'progress' });
                }
                return this.fail(this.failures.of(error, lostSignIn));
            }
            case 'turn/completed':
                return this.completed(params);
            case 'item/started':
                this.failures.recovered();
                this.answers.started(codexItemParams.parse(params).item);
                this.placeSteer(params);
                return this.events.push(...this.items.of(method, params));
            default:
                return this.events.push(
                    ...this.items
                        .of(method, params)
                        .filter((event) => !(this.aborting && event.type === 'text-end'))
                );
        }
    }

    private placeSteer(params: unknown) {
        const { item } = codexItemParams.parse(params);
        if (item.type === 'userMessage' && item.clientId) {
            this.steers.placed(item.clientId);
        }
    }

    private step(usage: RuntimeTokenUsage) {
        this.items.answered();
        this.usage = addTokenUsage(this.usage, usage);
        this.deps.thread.sampled(usage.inputTokens);
        this.events.push({ contextTokens: usage.inputTokens, type: 'step-finish', usage });
    }

    private completed(params: unknown) {
        const { turn } = codexTurnCompletedParams.parse(params);
        if (this.turnId && turn.id !== this.turnId) {
            return;
        }
        if (turn.error && this.canCompact(turn.error)) {
            this.outgrew = true;
            this.turnId = null;
            void this.submit([]);
        } else if (turn.error) {
            this.fail(this.failures.of(turn.error, this.deps.thread.process.lostSignIn()));
        } else {
            this.finish();
        }
    }

    private canCompact(error: CodexError) {
        return !(this.outgrew || this.aborting) && outgrewContext(error);
    }

    private fail(event: TurnEvent) {
        if (this.aborting) {
            this.finish();
        } else if (!this.finished) {
            this.events.push(event);
            this.close();
        }
    }

    private finish() {
        if (this.finished) {
            return;
        }
        this.events.push(
            this.aborting
                ? { type: 'abort' }
                : { claudePlanUsage: null, type: 'turn-finish', usage: this.usage }
        );
        this.close();
    }

    private close() {
        this.finished = true;
        this.stopListening();
        this.failures.recovered();
        this.tools.abort();
        this.deps.signal.removeEventListener('abort', this.onAbort);
        this.events.end();
        this.steers.close();
        this.settled.resolve();
    }
}

const delivered: SteerResult = { delivered: true };
const idle: SteerResult = { delivered: false, reason: 'idle' };

function refused(error: unknown) {
    const result: SteerResult = { delivered: false, error, reason: 'failed' };
    return result;
}

function textInput(text: string) {
    return { text, text_elements: [], type: 'text' };
}
