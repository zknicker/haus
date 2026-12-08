import { afterAll, beforeAll, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { installFakeDom } from '../../../test-support/fake-dom.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';
import type { TurnRowTitle } from './agent-turn-row-model.ts';
import { useTurnRowTitles } from './use-turn-row-titles.ts';

let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});
afterAll(() => restoreDom());

test('a running turn is titled by the trigger it reads before it settles', async () => {
    const running = turn('run_live', 'active', null);
    const settled = turn('run_done', 'settled', {
        chatId: 'cht_product',
        kind: 'reminder',
    });
    const quoted = turn('run_quoted', 'settled', {
        author: 'human',
        chatId: 'cht_product',
        kind: 'message',
        messageId: 'msg_quoted',
        preview: { attachmentCount: 0, content: '**Draft** the launch post' },
    });
    const harness = await mount([running, settled, quoted], (titleOf) => {
        const title = titleOf(running);
        return title.kind === 'text' && title.place !== null;
    });

    expect(harness.titleOf(running)).toEqual({
        kind: 'text',
        place: '#product',
        text: 'Ship the changelog',
    });
    expect(harness.titleOf(settled)).toEqual({
        kind: 'text',
        place: '#product',
        text: 'Reminder',
    });
    expect(harness.titleOf(quoted)).toEqual({
        kind: 'text',
        place: '#product',
        text: 'Draft the launch post',
    });
    expect(harness.paths().filter((path) => path === 'agent.runTrigger')).toHaveLength(1);
    expect(harness.paths()).not.toContain('chat.messages');
    await harness.unmount();
});

function turn(
    runId: string,
    kind: 'active' | 'settled',
    trigger: AgentActivityTurn['trigger']
): AgentActivityTurn {
    const base = {
        durationMs: 1000,
        events: [],
        messageCount: 0,
        operationCount: 0,
        operations: [],
        runId,
        startedAt: '2026-10-06T12:00:00.000Z',
        trigger,
    };
    return kind === 'active'
        ? { ...base, kind }
        : {
              ...base,
              endedAt: '2026-10-06T12:00:01.000Z',
              failureKind: null,
              kind,
              outputProduced: false,
              status: 'completed',
          };
}

const responses: Record<string, (input: Record<string, unknown>) => unknown> = {
    'agent.runTrigger': (input) => ({
        trigger:
            input.runId === 'run_live'
                ? {
                      author: 'human',
                      chatId: 'cht_product',
                      kind: 'message',
                      messageId: 'msg_live',
                      preview: { attachmentCount: 0, content: 'Ship the changelog' },
                  }
                : null,
    }),
    'chat.list': () => [{ id: 'cht_product', kind: 'channel', name: 'product' }],
};

type TitleOf = (turn: AgentActivityTurn) => TurnRowTitle;

async function mount(turns: readonly AgentActivityTurn[], settled: (titleOf: TitleOf) => boolean) {
    const paths: string[] = [];
    const link: TRPCLink<never> =
        () =>
        ({ op }) =>
            observable((observer) => {
                paths.push(op.path);
                const respond = responses[op.path];
                if (!respond) {
                    observer.error(new Error(`Unexpected ${op.path}`) as never);
                    return;
                }
                observer.next({ result: { data: respond(op.input as Record<string, unknown>) } });
                observer.complete();
            });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const client = hausTrpc.createClient({ links: [link as never] });
    let latest: TitleOf | undefined;
    const { promise: ready, resolve } = Promise.withResolvers<void>();
    function Probe() {
        const titleOf = useTurnRowTitles('srv_one', 'agt_one', turns);
        React.useEffect(() => {
            latest = titleOf;
            if (settled(titleOf)) {
                resolve();
            }
        });
        return null;
    }
    const root = createRoot(document.createElement('div') as unknown as Element);
    root.render(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <Probe />
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
    await ready;
    return {
        paths: () => paths,
        titleOf: (target: AgentActivityTurn) => {
            if (!latest) {
                throw new Error('Probe has not rendered');
            }
            return latest(target);
        },
        unmount: () => {
            root.unmount();
            queryClient.clear();
            const flushed = Promise.withResolvers<void>();
            createRoot(document.createElement('div') as unknown as Element).render(
                <Flushed onFlushed={flushed.resolve} />
            );
            return flushed.promise;
        },
    };
}

function Flushed({ onFlushed }: { onFlushed: () => void }) {
    React.useEffect(onFlushed);
    return null;
}
