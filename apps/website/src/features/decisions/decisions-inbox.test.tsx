import { describe, expect, test } from 'bun:test';
import type { OpenDecision } from '@haus/api';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { DecisionStack } from './decision-stack.tsx';
import { inboxSelectedId } from './decisions-inbox.tsx';
import { inboxDecisionRoute } from './inbox-decision-link.ts';
import { mergeInboxDecisions } from './use-inbox-decisions.ts';

const serverId = 'srv_1';

describe('Inbox Decisions', () => {
    test('keeps answered Decisions for the visit, in the order they were asked', () => {
        const first = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const second = entry('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
        const visited = new Map([
            ['dcs_a', { entry: first, outcome: { answer: 'Merge it', kind: 'answered' as const } }],
        ]);
        const merged = mergeInboxDecisions([second], visited, new Map());
        expect(merged.map((item) => item.entry.decision.id)).toEqual(['dcs_a', 'dcs_b']);
        expect(merged[0]?.outcome).toEqual({ answer: 'Merge it', kind: 'answered' });
        expect(merged[1]?.outcome).toBeNull();
    });

    test('carries feedback onto the Decision it belongs to', () => {
        const open = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const merged = mergeInboxDecisions(
            [open],
            new Map(),
            new Map([['dcs_a', 'Your answer didn’t send. Try again.']])
        );
        expect(merged[0]?.feedback).toBe('Your answer didn’t send. Try again.');
    });

    test('a link selects its Decision while shown, else the first open one', () => {
        const first = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const second = entry('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
        const shown = mergeInboxDecisions([first, second], new Map(), new Map());
        expect(inboxDecisionRoute('acme', 'dcs_b')).toBe('/s/acme/inbox?d=dcs_b');
        expect(inboxSelectedId(shown, 'dcs_b')).toBe('dcs_b');
        expect(inboxSelectedId(shown, 'dcs_gone')).toBe('dcs_a');
        expect(inboxSelectedId([], 'dcs_gone')).toBeNull();
    });

    test('renders open cards with their options and answered ones as one line', () => {
        const open = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const done = entry('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
        const html = renderWithTrpc(
            <DecisionStack
                chatHref={() => '/s/acme/chats/cht_1'}
                decisions={[
                    { entry: open, feedback: null, outcome: null },
                    { entry: done, feedback: null, outcome: { answer: 'Raise', kind: 'answered' } },
                ]}
                onAnswer={() => undefined}
                selectedId="dcs_a"
            />
        );
        expect(html).toContain('Merge the fix?');
        expect(html).toContain('Merge it');
        expect(html).toContain('Show me first');
        expect(html).toContain('Answered: Raise');
        expect(html).not.toContain('Keep it');
    });
});

function entry(id: string, createdAt: string, question: string) {
    const options = id === 'dcs_a' ? ['Merge it', 'Show me first'] : ['Raise', 'Keep it'];
    return {
        decision: {
            addresseeUserId: 'usr_zach',
            askerAgentId: 'agt_blippy',
            chatId: 'cht_1',
            createdAt,
            dueAt: null,
            evidence: 'Evidence.',
            id,
            messageId: `msg_${id}`,
            options,
            question,
            recommendedIndex: 0,
            status: 'open',
        },
        message: {
            attachments: [],
            author: { agentId: 'agt_blippy', kind: 'agent' },
            body: { kind: 'text' },
            chatId: 'cht_1',
            content: question,
            createdAt,
            driveCitations: [],
            id: `msg_${id}`,
            imageGenerations: [],
            nonce: `nonce_${id}`,
            reactions: [],
            reply: null,
            runId: null,
            sequence: 1,
            serverId,
            sessionGeneration: null,
            taskLinks: [],
        },
        source: { chatId: 'cht_1', kind: 'channel', name: 'shop' },
    } satisfies OpenDecision;
}
