import { compactionFacts, type RuntimeTokenUsage, type TurnEvent } from '../turn/turn-event.ts';
import type { CodexAnswers } from './codex-answers.ts';
import {
    type CodexItem,
    type CodexTokens,
    codexDeltaParams,
    codexItemParams,
} from './codex-messages.ts';

const partBreak = '\n\n';

interface Thought {
    readonly id: string;
    isStarted: boolean;
    part: string;
    shown: number;
}

export class CodexItemEvents {
    private readonly parts = { seen: 0, shown: 0 };
    private thought: Thought | null = null;

    constructor(private readonly answers: CodexAnswers) {}

    answered() {
        this.parts.seen = 0;
        this.parts.shown = 0;
    }

    retrying() {
        this.parts.seen = 0;
        return this.endThought();
    }

    of(method: string, params: unknown) {
        switch (method) {
            case 'item/started':
                return this.started(codexItemParams.parse(params).item);
            case 'item/completed':
                return this.completed(codexItemParams.parse(params).item);
            case 'item/reasoning/summaryPartAdded':
                return this.endPart();
            case 'item/reasoning/summaryTextDelta':
                if (this.thought) {
                    this.thought.part += codexDeltaParams.parse(params).delta;
                }
                return emitted({ nativeType: method, type: 'progress' });
            default:
                return emitted({ nativeType: method, type: 'progress' });
        }
    }

    private started(item: CodexItem) {
        if (item.type === 'reasoning') {
            const isStarted = this.parts.seen >= this.parts.shown;
            this.thought = { id: item.id, isStarted, part: '', shown: 0 };
            return isStarted ? emitted({ id: item.id, type: 'reasoning-start' }) : emitted();
        }
        if (item.type === 'contextCompaction') {
            return emitted({ ...compactionFacts(item.id), input: {}, type: 'tool-call' });
        }
        return emitted({ nativeType: `item/started ${item.type}`, type: 'progress' });
    }

    private completed(item: CodexItem) {
        switch (item.type) {
            case 'agentMessage':
                return emitted(
                    { id: item.id, text: item.text ?? '', type: 'text-delta' },
                    { id: item.id, type: 'text-end' }
                );
            case 'contextCompaction':
                return emitted({
                    ...compactionFacts(item.id),
                    output: this.answers.compaction,
                    type: 'tool-result',
                });
            case 'reasoning':
                return emitted(...this.endPart(), ...this.endThought());
            case 'webSearch': {
                const { input, toolName } = searched(item);
                const facts = {
                    nativeName: 'web_search',
                    providerExecuted: true,
                    toolCallId: item.id,
                    toolName,
                } as const;
                return emitted(
                    { ...facts, input, type: 'tool-call' },
                    { ...facts, output: input, type: 'tool-result' }
                );
            }
            default:
                return emitted();
        }
    }

    private endPart() {
        const { parts, thought } = this;
        if (!thought?.part) {
            return emitted();
        }
        const { id, isStarted, part } = thought;
        thought.part = '';
        parts.seen += 1;
        if (parts.seen <= parts.shown) {
            return emitted();
        }
        parts.shown = parts.seen;
        thought.isStarted = true;
        thought.shown += 1;
        const text = thought.shown > 1 ? partBreak + part : part;
        const delta: TurnEvent = { id, text, type: 'reasoning-delta' };
        return isStarted ? emitted(delta) : emitted({ id, type: 'reasoning-start' }, delta);
    }

    private endThought() {
        const { thought } = this;
        this.thought = null;
        return thought?.isStarted ? emitted({ id: thought.id, type: 'reasoning-end' }) : emitted();
    }
}

export function codexTokenUsage(tokens: CodexTokens) {
    const usage: RuntimeTokenUsage = {
        cacheReadTokens: tokens.cachedInputTokens,
        cacheWriteTokens: tokens.cacheWriteInputTokens,
        inputTokens: tokens.inputTokens,
        outputTokens: tokens.outputTokens,
        totalTokens: tokens.totalTokens,
    };
    return usage;
}

function emitted(...events: readonly TurnEvent[]) {
    return events;
}

function searched({ action, query }: CodexItem) {
    return action?.url
        ? { input: { url: action.url }, toolName: 'WebFetch' }
        : { input: { query }, toolName: 'webSearch' };
}
