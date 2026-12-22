import { describe, expect, test } from 'bun:test';
import type { ModelConnectionsRead } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { testConnection } from '../../features/settings/models/connections/model-connection.fixture.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { useModelConnectionEdits, useSaveModelCredential } from './use-model-connections.ts';

installRealtimeTestDom();

const serverId = 'srv_1';
const listKey = getQueryKey(hausTrpc.modelConnections.list, { serverId }, 'query');
const mutation = (path: string, input: unknown) => ({ input, path, type: 'mutation' });

function mountHook<T>(useHook: () => T, answer?: (call: RecordedCall) => unknown) {
    return mountCallHook(useHook, answer, (queryClient) =>
        queryClient.setQueryData(listKey, { connections: [], runnerModels: null })
    );
}

describe('model connection edits', () => {
    test('Connect sends the pasted credential, refreshes the list, and keeps no copy of it', async () => {
        const { harness, hook, mounted } = await mountHook(
            () => useSaveModelCredential(serverId),
            () => testConnection()
        );
        await harness.act(() =>
            hook().save({
                credential: { kind: 'setup-token', token: 'sk-ant-oat01-token' },
                label: 'Claude plan',
                provider: 'claude',
            })
        );
        expect(harness.calls).toEqual([
            mutation('modelConnections.add', {
                credential: { kind: 'setup-token', token: 'sk-ant-oat01-token' },
                label: 'Claude plan',
                provider: 'claude',
                serverId,
            }),
        ]);
        expect(harness.queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
        expect(harness.queryClient.getMutationCache().getAll()).toEqual([]);
        expect(hook().isPending).toBe(false);
        await mounted.unmount();
    });

    test('rename, make default, remove, web search and the enable switch each name the one connection', async () => {
        const { harness, hook, mounted } = await mountHook(
            () => useModelConnectionEdits(serverId),
            () => ({ connections: [] })
        );
        const target = { connectionId: 'mcn_team', serverId };
        harness.queryClient.setQueryData(listKey, {
            connections: [testConnection({ id: 'mcn_team', webSearch: true })],
            runnerModels: null,
        });
        await harness.act(() => hook().rename('mcn_team', 'Team plan'));
        await harness.act(() => hook().makeDefault(testConnection({ id: 'mcn_team' })));
        await harness.act(() => hook().setWebSearch('mcn_team', false));
        await harness.act(() => hook().setEnabled('mcn_team', false));
        await harness.act(() => hook().remove('mcn_team'));
        expect(harness.calls).toEqual([
            mutation('modelConnections.rename', { ...target, label: 'Team plan' }),
            mutation('modelConnections.makeDefault', target),
            mutation('modelConnections.setWebSearch', { ...target, enabled: false }),
            mutation('modelConnections.setEnabled', { ...target, enabled: false }),
            mutation('modelConnections.remove', target),
        ]);
        expect(harness.queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
        await mounted.unmount();
    });
});

describe('row edits', () => {
    test('a new edit clears the failure an earlier one left on the row', async () => {
        const { harness, hook, mounted } = await mountHook(
            () => useModelConnectionEdits(serverId),
            (call) => {
                if (call.path === 'modelConnections.makeDefault') {
                    throw new Error('Haus could not reorder the connections.');
                }
                return testConnection({ id: 'mcn_team' });
            }
        );
        await harness.act(() => hook().makeDefault(testConnection({ id: 'mcn_team' })));
        expect(hook().error?.message).toBe('Haus could not reorder the connections.');
        await harness.act(() => hook().setWebSearch('mcn_team', true));
        expect(hook().error).toBeUndefined();
        await mounted.unmount();
    });
});

test('a default picked for one provider never drops the one picked for another', async () => {
    const plans = (['claude', 'gemini'] as const).flatMap((provider) =>
        ['first', 'second'].map((name) =>
            testConnection({
                id: `mcn_${provider}_${name}`,
                isDefault: name === 'first',
                label: `${provider} ${name}`,
                provider,
            })
        )
    );
    const answers = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()];
    const waiting = answers.values();
    const { harness, hook, mounted } = await mountCallHook(
        () => useModelConnectionEdits(serverId),
        () => waiting.next().value?.promise,
        (queryClient) =>
            queryClient.setQueryData(listKey, { connections: plans, runnerModels: null })
    );
    const pick = (id: string) => {
        const connection = plans.find((plan) => plan.id === id);
        if (connection) {
            void hook().makeDefault(connection);
        }
    };
    const defaults = () =>
        harness.queryClient
            .getQueryData<ModelConnectionsRead>(listKey)
            ?.connections.flatMap(({ id, isDefault }) => (isDefault ? [id] : []))
            .sort();
    await harness.act(async () => {
        void hook().setWebSearch('mcn_gemini_first', false);
        pick('mcn_claude_second');
        pick('mcn_gemini_second');
    });
    expect(defaults()).toEqual(['mcn_claude_second', 'mcn_gemini_second']);
    for (const answer of answers) {
        await harness.act(async () => answer.resolve(null));
    }
    expect(harness.calls.map(({ input, path }) => ({ input, path })).slice(1)).toEqual(
        ['mcn_claude_second', 'mcn_gemini_second'].map((connectionId) => ({
            input: { connectionId, serverId },
            path: 'modelConnections.makeDefault',
        }))
    );
    await mounted.unmount();
});

describe('web search', () => {
    test('the switch shows the pick at once and a refusal puts the old value back', async () => {
        const gemini = testConnection({
            authKind: 'api-key',
            id: 'mcn_gemini',
            label: 'Gemini key',
            provider: 'gemini',
            webSearch: true,
        });
        const answer = Promise.withResolvers();
        const { harness, hook, mounted } = await mountHook(
            () => useModelConnectionEdits(serverId),
            () => answer.promise
        );
        const webSearch = () =>
            harness.queryClient
                .getQueryData<ModelConnectionsRead>(listKey)
                ?.connections.map((connection) => connection.webSearch);
        harness.queryClient.setQueryData(listKey, { connections: [gemini], runnerModels: null });
        const saving = hook().setWebSearch('mcn_gemini', false);
        expect(webSearch()).toEqual([false]);
        answer.reject(new Error('The Server refused.'));
        await harness.act(() => saving);
        expect(webSearch()).toEqual([true]);
        expect(hook().error?.message).toBe('The Server refused.');
        await mounted.unmount();
    });
});

describe('reconnect', () => {
    test('a pasted Reconnect replaces the credential in place and keeps no copy of it', async () => {
        const { harness, hook, mounted } = await mountHook(
            () => useSaveModelCredential(serverId),
            () => testConnection({ id: 'mcn_team', label: 'Team plan' })
        );
        await harness.act(() =>
            hook().save({
                connectionId: 'mcn_team',
                credential: { kind: 'setup-token', token: 'sk-ant-oat01-renewed' },
            })
        );
        expect(harness.calls).toEqual([
            mutation('modelConnections.replaceCredential', {
                connectionId: 'mcn_team',
                credential: { kind: 'setup-token', token: 'sk-ant-oat01-renewed' },
                serverId,
            }),
        ]);
        expect(harness.queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
        expect(harness.queryClient.getMutationCache().getAll()).toEqual([]);
        await mounted.unmount();
    });
});
