import { describe, expect, test } from 'bun:test';
import type { Decision } from '@haus/api';
import { decisionAnswerFailure } from '../../hooks/decisions/use-answer-decision.ts';
import { closedDecisionText, decisionDueText, decisionSourceText } from './decision-copy.ts';

const base: Omit<Extract<Decision, { status: 'open' }>, 'status'> = {
    addresseeUserId: 'usr_zach',
    askerAgentId: 'agt_blippy',
    chatId: 'cht_1',
    createdAt: '2026-12-02T10:00:00.000Z',
    dueAt: null,
    evidence: 'Evidence.',
    id: 'dcs_1',
    messageId: 'msg_1',
    options: ['Merge it', 'Show me first'],
    question: 'Merge the fix?',
    recommendedIndex: 0,
};
const closedAt = '2026-12-02T11:00:00.000Z';
const names = { addressee: 'Zach', asker: 'Blippy' };

describe('closedDecisionText', () => {
    test('identifies the person without echoing the answer posted in chat', () => {
        for (const answerOptionIndex of [1, null]) {
            expect(
                closedDecisionText(
                    {
                        ...base,
                        answerMessageId: 'msg_2',
                        answerOptionIndex,
                        closedAt,
                        status: 'answered',
                    },
                    names
                )
            ).toBe('Answered by Zach');
        }
    });

    test('names each way a Decision closes without an answer', () => {
        const closed = (closeReason: Extract<Decision, { status: 'closed' }>['closeReason']) =>
            closedDecisionText({ ...base, closeReason, closedAt, status: 'closed' }, names);
        expect(closedDecisionText({ ...base, closedAt, status: 'withdrawn' }, names)).toBe(
            'Withdrawn by Blippy'
        );
        expect(closed('addressee_left')).toBe('Closed: Zach left');
        expect(closed('asker_retired')).toBe('Closed: Blippy was retired');
        expect(closed('source_closed')).toBe('Closed: the chat was archived');
    });
});

describe('decisionDueText', () => {
    const now = new Date(2026, 11, 2, 10, 0);
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();

    test('reads the due time against now', () => {
        expect(decisionDueText(null, now)).toBeNull();
        expect(decisionDueText(at(2, 9), now)).toEqual({ past: true, text: 'Past due' });
        expect(decisionDueText(at(2, 14), now)).toEqual({ past: false, text: 'Due today' });
        expect(decisionDueText(at(2, 23), now)).toEqual({ past: false, text: 'Due tonight' });
        expect(decisionDueText(at(3, 9), now)).toEqual({ past: false, text: 'Due tomorrow' });
    });
});

test('decisionSourceText names where the Decision was asked', () => {
    expect(decisionSourceText({ chatId: 'c', kind: 'channel', name: 'shop' }, 'Blippy')).toBe(
        'Blippy · #shop'
    );
    expect(decisionSourceText({ chatId: 'c', kind: 'captain', name: 'Blippy' }, 'Blippy')).toBe(
        'Blippy'
    );
    expect(
        decisionSourceText(
            { chatId: 'c', kind: 'task', name: 'Fix tax rounding', taskShortId: 'T-4' },
            'Blippy'
        )
    ).toBe('Blippy · Fix tax rounding');
});

test('decisionAnswerFailure maps each refusal the Server sends', () => {
    expect(decisionAnswerFailure('CONFLICT')).toBe('closed');
    expect(decisionAnswerFailure('FORBIDDEN')).toBe('denied');
    expect(decisionAnswerFailure('NOT_FOUND')).toBe('gone');
    expect(decisionAnswerFailure('BAD_REQUEST')).toBe('invalid');
    expect(decisionAnswerFailure(undefined)).toBe('failed');
});
