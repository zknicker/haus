import { describe, expect, test } from 'bun:test';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { DecisionStack } from './decision-stack.tsx';
import { inboxSelectedId } from './decisions-inbox.tsx';
import { InboxActivity } from './inbox-activity.tsx';
import { inboxDecisionRoute } from './inbox-decision-link.ts';
import { openDecisionFixture } from './open-decision.fixture.ts';
import { mergeInboxDecisions } from './use-inbox-decisions.ts';

const entry = openDecisionFixture;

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

    test('a link selects its Decision while shown and never falls through to another card', () => {
        const first = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const second = entry('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
        const shown = mergeInboxDecisions([first, second], new Map(), new Map());
        expect(inboxDecisionRoute('acme', 'dcs_b')).toBe('/s/acme/inbox?d=dcs_b');
        expect(inboxSelectedId(shown, 'dcs_b')).toBe('dcs_b');
        expect(inboxSelectedId(shown, 'dcs_gone')).toBeNull();
        expect(inboxSelectedId([], 'dcs_gone')).toBeNull();
    });

    test('renders open cards with their options and answered ones as one line', () => {
        const open = entry('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
        const done = entry('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
        const html = renderWithTrpc(
            <MemoryRouter>
                <DecisionStack
                    chatHref={() => '/s/acme/chats/cht_1'}
                    decisions={[
                        { entry: open, feedback: null, outcome: null },
                        {
                            entry: done,
                            feedback: null,
                            outcome: { answer: 'Raise', kind: 'answered' },
                        },
                    ]}
                    onAnswer={() => undefined}
                    serverSlug="acme"
                    selectedId="dcs_a"
                />
            </MemoryRouter>
        );
        expect(html).toContain('Merge the fix?');
        expect(html).toContain('Merge it');
        expect(html).toContain('Show me first');
        expect(html).toContain('Answered: Raise');
        expect(html).not.toContain('Keep it');
    });
});

test('the same Issue can appear as separate pickup, pause, and resume rows', () => {
    const issue = {
        agentId: 'agt_blippy',
        byCrew: false,
        code: 'TECH-65',
        title: 'Verify reminder health',
    };
    const html = renderWithTrpc(
        <MemoryRouter>
            <Routes>
                <Route element={<Outlet context={{ server: { id: 'srv_1', slug: 'acme' } }} />}>
                    <Route
                        index
                        element={
                            <InboxActivity
                                selectedId="pause"
                                onSelect={() => undefined}
                                entries={[
                                    {
                                        ...issue,
                                        id: 'resume',
                                        kind: 'resume',
                                        createdAt: '2026-12-19T01:15:46.823Z',
                                    },
                                    {
                                        ...issue,
                                        id: 'pause',
                                        kind: 'wait',
                                        reason: 'Second check',
                                        nextCheckAt: '2026-12-19T01:15:40.000Z',
                                        createdAt: '2026-12-19T01:12:40.000Z',
                                    },
                                    {
                                        ...issue,
                                        id: 'pickup',
                                        kind: 'pickup',
                                        createdAt: '2026-12-19T01:12:34.266Z',
                                    },
                                ]}
                            />
                        }
                    />
                </Route>
            </Routes>
        </MemoryRouter>
    );
    expect(html.match(/role="option"/gu)).toHaveLength(3);
    expect(html).toMatch(/resumed.*paused.*picked up/su);
    expect(html.match(/aria-selected="true"/gu)).toHaveLength(1);
});
