import type { WebhookTrigger } from '@haus/api';
import { Toast } from '@heroui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TRPCClientError } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { testAgent } from '../agent.fixture.ts';
import type { TriggerSheetMode } from './agent-trigger-model.ts';
import { TriggerSheet } from './trigger-sheet.tsx';

declare global {
    interface Window {
        create: (title: string, secret: string) => void;
        refuse: (path: string, message: string) => void;
        sent: string[];
    }
}

const held = new Map<string, ReturnType<typeof Promise.withResolvers<unknown>>>();
window.sent = [];
window.create = (title, secret) => {
    const trigger = webhookTrigger(title);
    held.get('trigger.create')?.resolve({ curl: 'curl', secret, trigger, url: trigger.url });
};
window.refuse = (path, message) => held.get(path)?.reject(new TRPCClientError(message));

const client = hausTrpc.createClient({
    links: [
        () =>
            ({ op }) =>
                observable((observer) => {
                    const settle = Promise.withResolvers<unknown>();
                    if (op.type === 'query') {
                        settle.resolve([]);
                    } else {
                        held.set(op.path, settle);
                        window.sent.push(op.path);
                    }
                    settle.promise.then(
                        (data) => {
                            observer.next({ result: { data } });
                            observer.complete();
                        },
                        (refusal: TRPCClientError<never>) => observer.error(refusal)
                    );
                }),
    ],
});
const queryClient = new QueryClient();

function Triggers() {
    const [mode, setMode] = React.useState<TriggerSheetMode | null>(null);
    const open = (title: string) => () =>
        setMode({ kind: 'detail', trigger: webhookTrigger(title) });
    return (
        <>
            <button onClick={() => setMode({ kind: 'create' })} type="button">
                Open new
            </button>
            <button onClick={open('Alpha')} type="button">
                Open Alpha
            </button>
            <button onClick={open('Beta')} type="button">
                Open Beta
            </button>
            <button onClick={open('Gamma')} type="button">
                Open Gamma
            </button>
            <TriggerSheet
                agent={testAgent()}
                mode={mode}
                onCreated={(trigger) => setMode({ kind: 'detail', trigger })}
                onOpenChange={(isOpen) => !isOpen && setMode(null)}
                serverId="srv_1"
            />
        </>
    );
}

function webhookTrigger(title: string) {
    const at = '2026-12-01T12:00:00.000Z';
    return {
        anchorChatId: 'cht_1',
        anchorMessageId: null,
        createdAt: at,
        createdByHandle: 'zach',
        createdByUserId: 'usr_1',
        disabledAt: null,
        fireCount: 0,
        id: `trg_${title}`,
        instruction: null,
        kind: 'webhook',
        lastFiredAt: null,
        ownerAgentId: 'agt_1',
        ownerHandle: 'tiny',
        status: 'armed',
        title,
        updatedAt: at,
        url: 'https://haus.example/hooks/1',
        version: 1,
    } satisfies WebhookTrigger;
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(
    <QueryClientProvider client={queryClient}>
        <hausTrpc.Provider client={client} queryClient={queryClient}>
            <Triggers />
            <Toast.Provider />
        </hausTrpc.Provider>
    </QueryClientProvider>
);
