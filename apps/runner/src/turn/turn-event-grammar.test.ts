import { expect, test } from 'bun:test';
import { turnEventGrammar } from './turn-event-grammar.test-support.ts';
import type { TurnEvent } from './turn-event.ts';

const call = (toolCallId: string) =>
    ({ input: {}, toolCallId, toolName: 'bash', type: 'tool-call' }) as const;
const result = (toolCallId: string) =>
    ({ output: '', toolCallId, toolName: 'bash', type: 'tool-result' }) as const;
const finish = { claudePlanUsage: null, type: 'turn-finish', usage: null } as const;

test('a well-formed turn has no violations', () => {
    const events: TurnEvent[] = [
        { id: 'r1', type: 'reasoning-start' },
        { id: 'r1', text: 'Plan.', type: 'reasoning-delta' },
        { id: 'r1', type: 'reasoning-end' },
        call('c1'),
        result('c1'),
        { id: 't1', text: 'Done.', type: 'text-delta' },
        finish,
    ];

    expect(turnEventGrammar(events)).toEqual([]);
});

test('each broken ordering rule is named', () => {
    const events: TurnEvent[] = [
        result('c0'),
        { id: 'r1', type: 'reasoning-end' },
        { id: 'r2', text: 'Stray.', type: 'reasoning-delta' },
        { id: 'r3', type: 'reasoning-start' },
        call('c1'),
        finish,
        { type: 'abort' },
    ];

    expect(turnEventGrammar(events)).toEqual([
        'tool-result c0 without an open tool-call',
        'reasoning-end r1 without reasoning-start',
        'reasoning-delta r2 outside reasoning',
        'turn-finish with tool-call c1 open',
        'turn-finish with reasoning r3 open',
        'abort after turn-finish',
    ]);
});

test('a turn needs a terminal event, and a fatal error is one', () => {
    expect(turnEventGrammar([call('c1')])).toEqual(['no terminal event']);
    expect(turnEventGrammar([call('c1')], 'stream')).toEqual([]);
    expect(
        turnEventGrammar([call('c1'), { error: new Error('boom'), type: 'error' }, finish])
    ).toEqual(['turn-finish after error']);
});
