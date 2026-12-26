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
    readonly kind: 'reasoning' | 'text';
    readonly messageId: string;
    text: string;
}

export class AntigravityEvents {
    private block: Block | null = null;
    private counted: z.infer<typeof tokensSchema> = none;
    private empty = 0;
    private readonly searches = new Set<string>();

    constructor(
        private contextTokens: number | null,
        private readonly compactAtTokens: number,
        private readonly connection: RunnerModelConnection
    ) {}

    of(update: AcpUpdate) {
        switch (update.sessionUpdate) {
            case 'agent_message_chunk':
                return this.chunk('text', update);
            case 'agent_thought_chunk':
                return this.chunk('reasoning', update);
            case 'usage_update':
                return this.step(update);
            case 'tool_call':
            case 'tool_call_update':
                this.empty = 0;
                return emitted(...this.end(), ...this.tool(update));
            default:
                return emitted(progress(update));
        }
    }

    end() {
        const { block } = this;
        this.block = null;
        if (!block) {
            return emitted();
        }
        if (block.kind === 'reasoning') {
            return emitted({ id: block.id, type: 'reasoning-end' });
        }
        const failure = reportedFailure(block.text);
        if (failure !== null) {
            return emitted(antigravityFailure(failure, this.connection));
        }
        const text = block.text.replace(/^\n+/u, '');
        return text
            ? emitted(
                  { id: block.id, text, type: 'text-delta' },
                  { id: block.id, type: 'text-end' }
              )
            : emitted();
    }

    promptAnswered() {
        this.counted = none;
    }

    private chunk(kind: Block['kind'], update: AcpUpdate) {
        const { content, messageId } = chunkSchema.parse(update);
        const open = this.block?.kind === kind && this.block.messageId === messageId;
        const ended = open ? [] : this.end();
        this.block ??= { id: crypto.randomUUID(), kind, messageId, text: '' };
        const { id } = this.block;
        if (kind === 'text') {
            this.empty = 0;
            this.block.text += content.text;
            return emitted(...ended, progress(update));
        }
        const delta: TurnEvent = { id, text: content.text, type: 'reasoning-delta' };
        return open ? emitted(delta) : emitted(...ended, { id, type: 'reasoning-start' }, delta);
    }

    private tool(update: AcpUpdate) {
        const { name, rawInput, rawOutput, status, toolCallId } = toolSchema.parse(update);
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
        const ended = this.end();
        if (!total) {
            return emitted(...ended, progress(update));
        }
        this.empty += ended.some(({ type }) => type === 'text-delta') ? 0 : 1;
        if (this.empty > mostEmptyAnswers) {
            return emitted(...ended, { error: new Error(emptyAnswers), type: 'error' });
        }
        const usage = usageBetween(this.counted, total);
        this.counted = total;
        return emitted(...ended, ...this.compaction(used), {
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
