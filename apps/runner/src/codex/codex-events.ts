import * as z from 'zod';
import { compactionFacts, type RuntimeTokenUsage, type TurnEvent } from '../turn/turn-event.ts';
import {
    type CodexError,
    type CodexItem,
    type CodexTokens,
    codexDeltaParams,
    codexItemParams,
    codexReasoningPartParams,
} from './codex-messages.ts';

const partBreak = '\n\n';

export class CodexItemEvents {
    private readonly streamed = new Set<string>();

    of(method: string, params: unknown) {
        switch (method) {
            case 'item/started':
                return started(codexItemParams.parse(params).item);
            case 'item/completed':
                return this.completed(codexItemParams.parse(params).item);
            case 'item/agentMessage/delta': {
                const { delta, itemId } = codexDeltaParams.parse(params);
                this.streamed.add(itemId);
                return emitted({ id: itemId, text: delta, type: 'text-delta' });
            }
            case 'item/reasoning/summaryPartAdded': {
                const { itemId, summaryIndex } = codexReasoningPartParams.parse(params);
                return summaryIndex > 0
                    ? emitted({ id: itemId, text: partBreak, type: 'reasoning-delta' })
                    : emitted();
            }
            case 'item/reasoning/summaryTextDelta': {
                const { delta, itemId } = codexDeltaParams.parse(params);
                return emitted({ id: itemId, text: delta, type: 'reasoning-delta' });
            }
            default:
                return emitted({ nativeType: method, type: 'progress' });
        }
    }

    private completed(item: CodexItem) {
        switch (item.type) {
            case 'agentMessage': {
                const whole =
                    item.text && !this.streamed.has(item.id)
                        ? emitted({ id: item.id, text: item.text, type: 'text-delta' })
                        : emitted();
                return emitted(...whole, { id: item.id, type: 'text-end' });
            }
            case 'contextCompaction':
                return emitted({ ...compactionFacts(item.id), output: {}, type: 'tool-result' });
            case 'reasoning':
                return emitted({ id: item.id, type: 'reasoning-end' });
            case 'webSearch':
                return emitted(
                    { ...searchFacts(item), input: { query: item.query }, type: 'tool-call' },
                    { ...searchFacts(item), output: { query: item.query }, type: 'tool-result' }
                );
            default:
                return emitted();
        }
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

export function isMeasured({ inputTokens, outputTokens }: CodexTokens) {
    return inputTokens + outputTokens > 0;
}

export function codexFailure(error: CodexError, lostSignIn: string | null) {
    const event: TurnEvent =
        lostSignIn || refusesAccess(error.codexErrorInfo)
            ? {
                  category: 'access',
                  severity: 'error',
                  title: lostSignIn ?? error.message,
                  type: 'session-failure',
              }
            : { error: new Error(`The Codex turn failed: ${error.message}`), type: 'error' };
    return event;
}

function emitted(...events: readonly TurnEvent[]) {
    return events;
}

function started(item: CodexItem) {
    if (item.type === 'reasoning') {
        return emitted({ id: item.id, type: 'reasoning-start' });
    }
    if (item.type === 'contextCompaction') {
        return emitted({ ...compactionFacts(item.id), input: {}, type: 'tool-call' });
    }
    return emitted({ nativeType: `item/started ${item.type}`, type: 'progress' });
}

function searchFacts(item: CodexItem) {
    return {
        nativeName: 'web_search',
        providerExecuted: true,
        toolCallId: item.id,
        toolName: 'webSearch',
    } as const;
}

export function refusesAccess(info: unknown) {
    if (info === 'unauthorized') {
        return true;
    }
    const { data } = failedStatus.safeParse(info);
    return Object.values(data ?? {}).some(
        ({ httpStatusCode }) => httpStatusCode === 401 || httpStatusCode === 403
    );
}

const failedStatus = z.record(z.string(), z.object({ httpStatusCode: z.number().nullable() }));
