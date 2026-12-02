import { describe, expect, test } from 'bun:test';
import { TRPCClientError } from '@trpc/client';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { fixtureServerId, openDecisionFixture } from './open-decision.fixture.ts';
import { decisionKey, decisionKeysActive } from './use-decision-keys.ts';
import { useInboxDecisions } from './use-inbox-decisions.ts';

installRealtimeTestDom();

const first = openDecisionFixture('dcs_a', '2026-12-02T09:00:00.000Z', 'Merge the fix?');
const second = openDecisionFixture('dcs_b', '2026-12-02T10:00:00.000Z', 'Raise the budget?');
const listKey = getQueryKey(hausTrpc.decision.listOpen, { serverId: fixtureServerId }, 'query');

describe('Inbox answers', () => {
    test('a quick second answer does not swallow the first one failing', async () => {
        const replies = new Map<
            string,
            { reject: (cause: unknown) => void; resolve: () => void }
        >();
        const answer = (call: RecordedCall) => {
            if (call.path !== 'decision.answer') {
                return null;
            }
            const { decisionId } = call.input as { decisionId: string };
            return new Promise((resolve, reject) => {
                replies.set(decisionId, { reject, resolve: () => resolve({ ok: true }) });
            });
        };
        const { harness, hook, mounted } = await mountCallHook(
            () => useInboxDecisions(fixtureServerId),
            answer,
            (queryClient) => queryClient.setQueryData(listKey, [first, second])
        );
        await harness.act(() => {
            hook().answer(first, { kind: 'option', optionIndex: 0 });
        });
        await harness.act(() => {
            hook().answer(second, { kind: 'option', optionIndex: 1 });
        });
        await harness.act(async () => {
            replies.get('dcs_b')?.resolve();
            replies.get('dcs_a')?.reject(new Error('offline'));
            await Promise.resolve();
        });
        await harness.act(() => Promise.resolve());

        const byId = new Map(hook().decisions?.map((item) => [item.entry.decision.id, item]));
        expect(byId.get('dcs_a')?.outcome).toBeNull();
        expect(byId.get('dcs_a')?.feedback).toBe('Your answer didn’t send. Try again.');
        expect(byId.get('dcs_b')?.outcome).toEqual({ answer: 'Keep it', kind: 'answered' });
        expect(byId.get('dcs_b')?.feedback).toBeNull();
        await mounted.unmount();
    });

    test('a Decision that closed first shows as closed, not answered', async () => {
        const { harness, hook, mounted } = await mountCallHook(
            () => useInboxDecisions(fixtureServerId),
            (call) => {
                if (call.path === 'decision.answer') {
                    throw new TRPCClientError('closed', {
                        result: {
                            error: { code: -32_009, data: { code: 'CONFLICT' }, message: 'closed' },
                        },
                    });
                }
                return call.path === 'decision.listOpen' ? [first] : null;
            },
            (queryClient) => queryClient.setQueryData(listKey, [first])
        );
        await harness.act(() => {
            hook().answer(first, { kind: 'option', optionIndex: 0 });
        });
        await harness.act(() => Promise.resolve());

        const [item] = hook().decisions ?? [];
        expect(item?.outcome).toEqual({ kind: 'closed' });
        expect(item?.feedback).toBe('This Decision closed before your answer went through.');
        await mounted.unmount();
    });
});

describe('Inbox keys', () => {
    test('act only while the Inbox is shown in the pane the person is using', () => {
        expect(decisionKeysActive({ focusedPane: true, shown: true })).toBe(true);
        expect(decisionKeysActive({ focusedPane: false, shown: true })).toBe(false);
        expect(decisionKeysActive({ focusedPane: true, shown: false })).toBe(false);
    });

    test('number keys answer, J and K move, modified keys pass through', () => {
        const press = (key: string, modifiers: { metaKey?: boolean } = {}) =>
            decisionKey({
                altKey: false,
                ctrlKey: false,
                key,
                metaKey: modifiers.metaKey ?? false,
                target: null,
            });
        expect(press('1')).toEqual({ index: 0, kind: 'answer' });
        expect(press('4')).toEqual({ index: 3, kind: 'answer' });
        expect(press('5')).toBeNull();
        expect(press('j')).toEqual({ kind: 'move', step: 1 });
        expect(press('k')).toEqual({ kind: 'move', step: -1 });
        expect(press('1', { metaKey: true })).toBeNull();
    });
});
