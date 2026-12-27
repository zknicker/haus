import type { RunnerModelConnection } from '@haus/api';
import * as z from 'zod';
import { compactionFacts, type RuntimeTokenUsage, type TurnEvent } from '../turn/turn-event.ts';
import type { AcpUpdate } from './acp-client.ts';
import { antigravityFailure, reportedFailure } from './antigravity-failure.ts';
import { isSearch } from './antigravity-home.ts';

const chunkSchema = z.object({
    content: z.object({ text: z.string().default('') }),
    messageId: z.string().default(''),
});

const tokensSchema = z.object({
    cachedReadTokens: z.number(),
    cachedWriteTokens: z.number(),
    inputTokens: z.number(),
    outputTokens: z.number(),
});

const usageSchema = z.object({
    _meta: z.object({ antigravity: z.object({ turnUsage: tokensSchema }) }).optional(),
    used: z.number(),
});

const toolSchema = z.object({
    name: z.string(),
    rawInput: z.object({ query: z.string().optional() }).optional(),
    rawOutput: z.unknown().optional(),
    status: z.string().optional(),
    toolCallId: z.string(),
});

const mostEmptyAnswers = 10;
const emptyAnswers = 'Gemini kept answering with nothing.';

const none = { cachedReadTokens: 0, cachedWriteTokens: 0, inputTokens: 0, outputTokens: 0 };

interface Block {
    readonly id: string;
    readonly messageId: string;
    text: string;
}

export class AntigravityEvents {
    private counted: z.infer<typeof tokensSchema> = none;
    private empty = 0;
    private readonly searches = new Set<string>();
    private steerWaits = false;
    private texts: Block[] = [];
    private thought: Omit<Block, 'text'> | null = null;

    constructor(
        private contextTokens: number | null,
        private readonly compactAtTokens: number,
        private readonly connection: RunnerModelConnection
    ) {}

    of(update: AcpUpdate) {
        switch (update.sessionUpdate) {
            case 'agent_message_chunk':
                return this.text(update);
            case 'agent_thought_chunk':
                return this.thinking(update);
            case 'usage_update':
                return this.step(update);
            case 'tool_call':
            case 'tool_call_update':
                this.empty = 0;
                return emitted(...this.finish(), ...this.tool(update));
            default:
                return emitted(progress(update));
        }
    }

    // WARNING: Antigravity asks again after a broken answer without a word; only what comes next shows a text held.
    finish() {
        const { texts } = this;
        this.texts = [];
        const failure = texts
            .map(({ text }) => reportedFailure(text))
            .find((text) => text !== null);
        return failure === undefined
            ? emitted(...this.endThought(), ...texts.flatMap(finishedText))
            : emitted(...this.endThought(), antigravityFailure(failure, this.connection));
    }

    promptAnswered() {
        this.counted = none;
    }

    steered() {
        this.steerWaits = true;
    }

    private text(update: AcpUpdate) {
        const { content, messageId } = chunkSchema.parse(update);
        const earlier = this.settleBefore(messageId);
        const thoughtEnded = this.endThought();
        const open = thoughtEnded.length > 0 ? undefined : this.texts.at(-1);
        this.empty = 0;
        if (open) {
            open.text += content.text;
        } else {
            this.texts.push({ id: crypto.randomUUID(), messageId, text: content.text });
        }
        return emitted(...earlier, ...thoughtEnded, progress(update));
    }

    private thinking(update: AcpUpdate) {
        const { content, messageId } = chunkSchema.parse(update);
        const earlier = this.settleBefore(messageId);
        const { thought } = this;
        if (thought?.messageId === messageId) {
            return emitted({ id: thought.id, text: content.text, type: 'reasoning-delta' });
        }
        const thoughtEnded = this.endThought();
        const id = crypto.randomUUID();
        this.thought = { id, messageId };
        return emitted(
            ...earlier,
            ...thoughtEnded,
            { id, type: 'reasoning-start' },
            { id, text: content.text, type: 'reasoning-delta' }
        );
    }

    private settleBefore(messageId: string) {
        if (this.texts.every((text) => text.messageId === messageId)) {
            return emitted();
        }
        const { steerWaits } = this;
        this.steerWaits = false;
        if (steerWaits) {
            return this.finish();
        }
        this.texts = [];
        return emitted();
    }

    private endThought() {
        const { thought } = this;
        this.thought = null;
        return thought ? emitted({ id: thought.id, type: 'reasoning-end' }) : emitted();
    }

    private tool(update: AcpUpdate) {
        const { name, rawInput, rawOutput, status, toolCallId } = toolSchema.parse(update);
        this.steerWaits &&= !(status === 'completed' || status === 'failed');
        if (!isSearch(name)) {
            return emitted(progress(update));
        }
        const input = { query: rawInput?.query };
        const facts = {
            nativeName: 'web_search',
            providerExecuted: true,
            toolCallId,
            toolName: 'webSearch',
        } as const;
        const isNew = !this.searches.has(toolCallId);
        this.searches.add(toolCallId);
        const begun: TurnEvent[] = isNew ? [{ ...facts, input, type: 'tool-call' }] : [];
        if (status === 'completed') {
            return emitted(...begun, { ...facts, output: input, type: 'tool-result' });
        }
        return status === 'failed'
            ? emitted(...begun, {
                  ...facts,
                  isError: true,
                  output: rawOutput ?? 'The search failed.',
                  type: 'tool-result',
              })
            : emitted(...begun, progress(update));
    }

    private step(update: AcpUpdate) {
        const { _meta, used } = usageSchema.parse(update);
        const total = _meta?.antigravity.turnUsage;
        if (!total) {
            return emitted(progress(update));
        }
        this.empty += 1;
        if (this.empty > mostEmptyAnswers) {
            return emitted({ error: new Error(emptyAnswers), type: 'error' });
        }
        const usage = usageBetween(this.counted, total);
        this.counted = total;
        return emitted(...this.compaction(used), {
            contextTokens: used,
            type: 'step-finish',
            usage,
        });
    }

    private compaction(tokensAfter: number) {
        const tokensBefore = this.contextTokens ?? 0;
        this.contextTokens = tokensAfter;
        if (tokensBefore < this.compactAtTokens / 2 || tokensAfter > tokensBefore / 2) {
            return emitted();
        }
        const facts = compactionFacts(crypto.randomUUID());
        return emitted(
            { ...facts, input: {}, type: 'tool-call' },
            { ...facts, output: { tokensAfter, tokensBefore }, type: 'tool-result' }
        );
    }
}

export function antigravityUsage(update: AcpUpdate) {
    const total = usageSchema.safeParse(update).data?._meta?.antigravity.turnUsage;
    return total ? usageBetween(none, total) : null;
}

function finishedText({ id, text }: Block) {
    const written = text.replace(/^\n+/u, '');
    return written
        ? emitted({ id, text: written, type: 'text-delta' }, { id, type: 'text-end' })
        : emitted();
}

function usageBetween(before: typeof none, total: typeof none) {
    const cacheReadTokens = total.cachedReadTokens - before.cachedReadTokens;
    const cacheWriteTokens = total.cachedWriteTokens - before.cachedWriteTokens;
    const inputTokens = total.inputTokens - before.inputTokens + cacheReadTokens + cacheWriteTokens;
    const outputTokens = total.outputTokens - before.outputTokens;
    const usage: RuntimeTokenUsage = {
        cacheReadTokens,
        cacheWriteTokens,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
    };
    return usage;
}

function progress({ sessionUpdate }: AcpUpdate) {
    const event: TurnEvent = { nativeType: sessionUpdate, type: 'progress' };
    return event;
}

function emitted(...events: readonly TurnEvent[]) {
    return events;
}
