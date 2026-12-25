import type { AgentReasoningEffort } from '@haus/api';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import { journaledInput, toolOutputOf } from '../tools/tool-journal.ts';
import { EventQueue } from '../turn/event-queue.ts';
import type { SteerResult } from '../turn/runtime-driver.ts';
import { addTokenUsage, type RuntimeTokenUsage, type TurnEvent } from '../turn/turn-event.ts';
import { CodexAnswers } from './codex-answers.ts';
import { CodexItemEvents, codexTokenUsage } from './codex-events.ts';
import { CodexFailures, outgrewContext, refusesAccess } from './codex-failure.ts';
import {
    type CodexError,
    codexErrorParams,
    codexItemParams,
    codexToolCallParams,
    codexTurnCompletedParams,
    codexTurnResult,
    codexUsageParams,
} from './codex-messages.ts';
import type { CodexRpc } from './codex-rpc.ts';
import { CodexSteers } from './codex-steers.ts';
import { runCodexTool } from './codex-tools.ts';

const interruptGraceMs = 5000;
const defaultEffort = 'medium';

interface CodexTurnDeps {
    readonly effort: AgentReasoningEffort;
    readonly lostSignIn: () => string | null;
    readonly modelId: string;
    readonly rpc: CodexRpc;
    readonly signal: AbortSignal;
    readonly threadId: string;
    readonly tools: RunTools;
}

export class CodexTurn {
    readonly events = new EventQueue<TurnEvent>();
    private readonly failures = new CodexFailures((failed) => this.fail(failed));
    private readonly items = new CodexItemEvents();
    private readonly settled = Promise.withResolvers<void>();
    private readonly steers = new CodexSteers();
    private readonly tools = new AbortController();
    private readonly answers = new CodexAnswers();
    private aborting = false;
    private finished = false;
    private outgrew = false;
    private stopListening: () => void = () => undefined;
    private turnId: string | null = null;
    private usage: RuntimeTokenUsage | null = null;
    isSubmitted = false;

    private constructor(private readonly deps: CodexTurnDeps) {}

    static async start(deps: CodexTurnDeps, prompt: string) {
        const turn = new CodexTurn(deps);
        await turn.begin(prompt);
        return turn;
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
            await this.deps.rpc.request('turn/steer', {
                clientUserMessageId: id,
                expectedTurnId: this.turnId,
                input: [textInput(text)],
                threadId: this.deps.threadId,
            });
        } catch (error) {
            this.steers.refused(id);
            return this.finished ? idle : refused(error);
        }
        return (await placed) ? delivered : idle;
    }

    private async begin(prompt: string) {
        const { rpc, signal, threadId } = this.deps;
        if (signal.aborted) {
            this.aborting = true;
            this.finish();
            return;
        }
        this.stopListening = rpc.listen(threadId, {
            notification: (method, params) => this.receive(method, params),
            request: (method, params) => this.serve(method, params),
        });
        void rpc.exited.then((error) => this.fail({ error, type: 'error' }));
        signal.addEventListener('abort', this.onAbort, { once: true });
        await this.submit([textInput(prompt)]);
    }

    private async submit(input: readonly ReturnType<typeof textInput>[]) {
        const { effort, modelId, rpc, threadId } = this.deps;
        try {
            const { turn } = codexTurnResult.parse(
                await rpc.request('turn/start', {
                    effort: effort === 'default' ? defaultEffort : effort,
                    input,
                    model: modelId,
                    summary: 'auto',
                    threadId,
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
        const { rpc, threadId } = this.deps;
        const killAfter = setTimeout(() => void rpc.close(), interruptGraceMs);
        this.settled.promise.then(() => clearTimeout(killAfter));
        rpc.request('turn/interrupt', { threadId, turnId: this.turnId }).catch(() => undefined);
    }

    private async serve(method: string, params: unknown) {
        if (method !== 'item/tool/call') {
            throw new Error(`Haus does not answer ${method}.`);
        }
        const call = codexToolCallParams.parse(params);
        const facts = { toolCallId: call.callId, toolName: call.tool };
        this.events.push({
            ...facts,
            input: journaledInput(call.tool, call.arguments),
            type: 'tool-call',
        });
        try {
            const outcome = await runCodexTool(this.deps.tools, {
                args: call.arguments,
                callId: call.callId,
                name: call.tool,
                signal: this.tools.signal,
            });
            this.events.push({
                ...facts,
                ...(outcome.invocation ? { invocation: outcome.invocation } : {}),
                ...(outcome.isError ? { isError: true } : {}),
                output: toolOutputOf(outcome.content),
                type: 'tool-result',
            });
            return toolResponse(outcome);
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
                const lostSignIn = this.deps.lostSignIn();
                if (willRetry && !lostSignIn && !refusesAccess(error.codexErrorInfo)) {
                    this.failures.retrying(error, this.answers.isCompacting);
                    return this.events.push({ nativeType: method, type: 'progress' });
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
        this.usage = addTokenUsage(this.usage, usage);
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
            this.fail(this.failures.of(turn.error, this.deps.lostSignIn()));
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

function toolResponse(outcome: ToolOutcome) {
    return {
        contentItems: outcome.content.map((part) =>
            part.type === 'text'
                ? { text: part.text, type: 'inputText' }
                : { imageUrl: `data:${part.mimeType};base64,${part.data}`, type: 'inputImage' }
        ),
        success: !outcome.isError,
    };
}
