import { expect, test } from 'bun:test';
import { turnEventGrammar } from '../turn/turn-event-grammar.test-support.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { parseClaudeMessage } from './claude-messages.ts';
import {
    claudeFixture,
    claudeFixtureNames,
    claudeNormalizer as normalizer,
} from './claude-replay.test-support.ts';

const toolCallId = 'toolu_01X3p4asrkkWuqZsz1j31jk1';

function replay(name: string) {
    const claude = normalizer([[toolCallId, 'completed']]);
    return claudeFixture(name).flatMap((message) => claude.normalize(parseClaudeMessage(message)));
}

function work(events: TurnEvent[]) {
    return events.filter((event) => event.type !== 'progress');
}

const text = (fragment: string) => ({ id: 'block-4', text: fragment, type: 'text-delta' as const });

test.each(claudeFixtureNames)('the recorded %s stream keeps the event order rules', (name) => {
    expect(turnEventGrammar(replay(name), 'stream')).toEqual([]);
});

test('a captured turn with a steer mid-tool normalizes to the spec vocabulary', () => {
    const events = replay('steer-mid-tool');
    expect(work(events)).toEqual([
        { id: 'block-1', type: 'reasoning-start' },
        { id: 'block-1', type: 'reasoning-end' },
        {
            input: { command: 'sleep 5' },
            nativeName: 'mcp__haus__bash',
            toolCallId,
            toolName: 'bash',
            type: 'tool-call',
        },
        {
            contextTokens: 2490,
            type: 'step-finish',
            usage: {
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
                inputTokens: 2490,
                outputTokens: 110,
                totalTokens: 2600,
            },
        },
        {
            invocation: 'completed',
            nativeName: 'mcp__haus__bash',
            output: 'ran:sleep 5',
            toolCallId,
            toolName: 'bash',
            type: 'tool-result',
        },
        { id: 'block-3', type: 'reasoning-start' },
        { id: 'block-3', type: 'reasoning-end' },
        text('Done'),
        text('. '),
        text('\n\nAlso'),
        text(','),
        text(' here'),
        text("'s the word you"),
        text(' asked'),
        text(' for: **banana**'),
        {
            contextTokens: 2729,
            type: 'step-finish',
            usage: {
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
                inputTokens: 2729,
                outputTokens: 78,
                totalTokens: 2807,
            },
        },
    ]);
    expect(events.filter((event) => event.type === 'progress')).toHaveLength(31);
});

test('a rejected login is a fatal access failure, and a provider tool keeps its identity', () => {
    const claude = normalizer();
    const auth = claude.normalize(
        parseClaudeMessage({
            error: 'authentication_failed',
            message: {
                content: [{ text: 'Invalid API key · Fix external API key', type: 'text' }],
            },
            parent_tool_use_id: null,
            session_id: 'session-1',
            type: 'assistant',
        })
    );
    expect(auth).toEqual([
        {
            category: 'access',
            severity: 'error',
            title: 'Invalid API key · Fix external API key',
            type: 'session-failure',
        },
    ]);
    const call = claude.normalize(
        parseClaudeMessage({
            message: {
                content: [
                    {
                        id: 'toolu_web',
                        input: { query: 'haus' },
                        name: 'WebSearch',
                        type: 'tool_use',
                    },
                ],
            },
            parent_tool_use_id: null,
            type: 'assistant',
        })
    );
    const result = claude.normalize(
        parseClaudeMessage({
            message: {
                content: [{ content: 'Results', tool_use_id: 'toolu_web', type: 'tool_result' }],
            },
            parent_tool_use_id: null,
            tool_use_result: { query: 'haus', results: [] },
            type: 'user',
        })
    );
    expect([...call, ...result]).toEqual([
        {
            input: { query: 'haus' },
            nativeName: 'WebSearch',
            providerExecuted: true,
            toolCallId: 'toolu_web',
            toolName: 'webSearch',
            type: 'tool-call',
        },
        {
            nativeName: 'WebSearch',
            output: { query: 'haus', results: [] },
            providerExecuted: true,
            toolCallId: 'toolu_web',
            toolName: 'webSearch',
            type: 'tool-result',
        },
    ]);
});
