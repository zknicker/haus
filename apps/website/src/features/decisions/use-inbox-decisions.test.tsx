import { describe, expect, test } from 'bun:test';
import type { DecisionAnswer, OpenDecision } from '@haus/api';
import { TRPCClientError } from '@trpc/client';
import { getQueryKey } from '@trpc/react-query';
import { decisionDraftKey } from '../../hooks/decisions/use-answer-decision.ts';
import { readFieldDraft } from '../../hooks/field-drafts.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { flushed } from '../../test-support/flushed.ts';
import { installNotices, shownNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { fixtureServerId, openDecisionFixture } from './open-decision.fixture.ts';
import { decisionKey, decisionKeysActive } from './use-decision-keys.ts';
import { useInboxDecisions } from './use-inbox-decisions.ts';

installRealtimeTestDom();
installNotices();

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
                return [first, second];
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

    test('a second press while the first answer is sending is not sent', async () => {
        const inbox = await mountInbox();
        expect(await inbox.answer({ kind: 'option', optionIndex: 0 })).toBe(true);
        expect(await inbox.answer({ kind: 'option', optionIndex: 1 })).toBe(false);
        await inbox.reply.resolve({ ok: true });
        expect(await inbox.answer({ kind: 'option', optionIndex: 1 })).toBe(false);
        expect(inbox.sent()).toEqual([{ kind: 'option', optionIndex: 0 }]);
        expect(inbox.shown()?.outcome).toEqual({ answer: 'Merge it', kind: 'answered' });
        await inbox.unmount();
    });

    test('an answered Decision leaves the open count at once and returns when refused', async () => {
        const inbox = await mountInbox();
        await inbox.answer({ kind: 'option', optionIndex: 0 });
        expect(inbox.open()).toEqual([]);
        await inbox.reply.reject(new Error('offline'));
        expect(inbox.open()).toEqual(['dcs_a']);
        expect(await inbox.answer({ kind: 'option', optionIndex: 0 })).toBe(true);
        await inbox.unmount();
    });

    test('a refused written answer is still there to send again', async () => {
        const inbox = await mountInbox();
        await inbox.answer({ kind: 'text', text: 'Merge it on Monday.' });
        expect(readFieldDraft(decisionDraftKey('dcs_a'))).toBeUndefined();
        await inbox.reply.reject(new Error('offline'));
        expect(readFieldDraft(decisionDraftKey('dcs_a'))?.text).toBe('Merge it on Monday.');
        await inbox.answer({ kind: 'option', optionIndex: 0 });
        await inbox.reply.resolve({ ok: true });
        expect(readFieldDraft(decisionDraftKey('dcs_a'))).toBeUndefined();
        await inbox.unmount();
    });

    test('a refusal that arrives after leaving the Inbox is said in a notice', async () => {
        const inbox = await mountInbox();
        await inbox.answer({ kind: 'option', optionIndex: 0 });
        await inbox.unmount();
        await inbox.reply.reject(new Error('offline'));
        expect(shownNotices()).toEqual(['Your answer didn’t send. Try again.']);
    });
});

async function mountInbox() {
    const sent: DecisionAnswer[] = [];
    let settle = Promise.withResolvers<unknown>();
    const { harness, hook, mounted } = await mountCallHook(
        () => useInboxDecisions(fixtureServerId),
        (call) => {
            if (call.path !== 'decision.answer') {
                return [first];
            }
            sent.push((call.input as { answer: DecisionAnswer }).answer);
            settle = Promise.withResolvers<unknown>();
            return settle.promise;
        },
        (queryClient) => queryClient.setQueryData(listKey, [first])
    );
    const settled = (how: () => void) =>
        harness.act(async () => {
            how();
            await flushed();
        });
    return {
        answer: async (value: DecisionAnswer) => {
            let taken: boolean | undefined;
            await harness.act(async () => {
                taken = hook().answer(first, value);
                await flushed();
            });
            return taken;
        },
        open: () =>
            harness.queryClient
                .getQueryData<OpenDecision[]>(listKey)
                ?.map(({ decision }) => decision.id),
        reply: {
            reject: (refusal: Error) => settled(() => settle.reject(refusal)),
            resolve: (answer: unknown) => settled(() => settle.resolve(answer)),
        },
        sent: () => sent,
        shown: () => hook().decisions?.[0],
        unmount: mounted.unmount,
    };
}

describe('Inbox keys', () => {
    test('act only while the Inbox is shown in the pane the person is using', () => {
        expect(decisionKeysActive({ focusedPane: true, shown: true })).toBe(true);
        expect(decisionKeysActive({ focusedPane: false, shown: true })).toBe(false);
        expect(decisionKeysActive({ focusedPane: true, shown: false })).toBe(false);
    });

    test('number keys answer, J and K move, modified keys pass through', () => {
        const press = (key: string, modifiers: { metaKey?: boolean; repeat?: boolean } = {}) =>
            decisionKey({
                altKey: false,
                ctrlKey: false,
                key,
                metaKey: modifiers.metaKey ?? false,
                repeat: modifiers.repeat ?? false,
                target: null,
            });
        expect(press('1')).toEqual({ index: 0, kind: 'answer' });
        expect(press('4')).toEqual({ index: 3, kind: 'answer' });
        expect(press('5')).toBeNull();
        expect(press('j')).toEqual({ kind: 'move', step: 1 });
        expect(press('k')).toEqual({ kind: 'move', step: -1 });
        expect(press('1', { metaKey: true })).toBeNull();
        expect(press('1', { repeat: true })).toBeNull();
        expect(press('j', { repeat: true })).toEqual({ kind: 'move', step: 1 });
    });
});
