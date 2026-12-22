import { expect, test } from 'bun:test';
import type { AgentActivityEvent, AgentTurnOperationCount } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { classAttribute } from '../../../lib/class-attribute.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';
import type { TurnRowTitle } from './agent-turn-row-model.ts';
import { TurnRowContent } from './agent-turn-row.tsx';

test('a titled row is one line: time, request, place, length — no action marks', () => {
    const markup = render(settled({ durationMs: 660_000 }), {
        kind: 'text',
        place: 'DM',
        text: 'Ship the changelog Then tag it',
    });
    expect(text(markup)).toEqual([time(), 'Ship the changelog Then tag it', 'DM', '11m']);
    expect(markup).toMatch(new RegExp(classAttribute('truncate', 'text-foreground')));
    expect(markup).toMatch(
        new RegExp(`<span ${classAttribute('shrink-0', 'font-normal', 'text-muted')}>DM</span>`)
    );
    expect(markup).not.toMatch(/font-medium|Failed|<svg/);
    expect(markup).toMatch(
        new RegExp(`<time ${classAttribute('whitespace-nowrap', 'text-muted', 'tabular-nums')}`)
    );
    expect(markup).toMatch(
        new RegExp(classAttribute('whitespace-nowrap', 'text-end', 'text-muted', 'tabular-nums'))
    );
});

test('a row without a visible request is titled, muted, by what the turn did', () => {
    const markup = render(
        settled({ messageCount: 0, operations: [op('editing_files', 3), op('reading_files', 4)] }),
        { kind: 'none' }
    );
    expect(text(markup)).toEqual([time(), 'Edited 3 files · read 4', '1m']);
    expect(markup).toMatch(
        new RegExp(`${classAttribute('min-w-0', 'truncate', 'text-muted')}>Edited`)
    );
});

test('a failed row shows only its glyph, with the folded repeat count', () => {
    const markup = render(settled({ status: 'failed' }), { kind: 'none' }, 3);
    expect(text(markup)).toEqual([time(), 'Failed', 'Sent 1 message', '3×', '1m']);
    expect(markup).toMatch(new RegExp(`${classAttribute('text-danger')} title="Failed"`));
    expect(render(settled(), { kind: 'none' })).not.toContain('title=');
});

test('an interrupted row takes the warning glyph', () => {
    const markup = render(settled({ status: 'interrupted' }), { kind: 'none' });
    expect(markup).toMatch(new RegExp(`${classAttribute('text-warning')} title="Interrupted"`));
});

test('a running row shows a spinner glyph and a live length', () => {
    const markup = render(
        { ...base(), kind: 'active', startedAt: new Date(Date.now() - 42_000).toISOString() },
        { kind: 'pending', place: '#product' }
    );
    expect(markup).toContain('Working');
    expect(markup).toMatch(/>4[23]s</);
});

test('a titled running row says when its Agent is compacting', () => {
    const compacting = {
        agentId: 'agt_one',
        category: 'compacting',
        id: 'aev_one',
        occurredAt: startedAt,
        phase: 'started',
        position: 3,
        producer: 'computer',
        producerId: 'runner',
        producerSequence: 2,
        runId: 'run_one',
        serverId: 'srv_one',
    } satisfies AgentActivityEvent;
    const title = { kind: 'text', place: '#tech', text: 'Ship it' } satisfies TurnRowTitle;
    const row = (event: AgentActivityEvent) =>
        text(render({ ...base(), events: [event], kind: 'active' }, title));
    expect(row(compacting)).toContain('Compacting context…');
    expect(row({ ...compacting, phase: 'completed' })).not.toContain('Compacted context');
});

function op(category: AgentTurnOperationCount['category'], completed: number) {
    return { category, completed, failed: 0, interrupted: 0 };
}

function render(turn: AgentActivityTurn, title: TurnRowTitle, count = 1) {
    return renderToStaticMarkup(
        <TurnRowContent row={{ count, latest: turn, since: turn.startedAt }} title={title} />
    );
}

function text(markup: string) {
    return [...markup.matchAll(/>([^<>]+)</g)].map((match) => match[1] ?? '');
}

const startedAt = '2026-10-06T12:00:00.000Z';

function time() {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: true, minute: '2-digit' })
        .format(new Date(startedAt))
        .toLowerCase();
}

function base() {
    return {
        durationMs: 60_000,
        events: [],
        messageCount: 1,
        operationCount: 0,
        operations: [],
        runId: 'run_one',
        startedAt,
        trigger: null,
    };
}

function settled(overrides: Partial<Extract<AgentActivityTurn, { kind: 'settled' }>> = {}) {
    return {
        ...base(),
        endedAt: startedAt,
        failureKind: null,
        kind: 'settled',
        outputProduced: true,
        status: 'completed',
        ...overrides,
    } satisfies AgentActivityTurn;
}
