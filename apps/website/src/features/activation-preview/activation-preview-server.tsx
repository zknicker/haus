import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TRPCClientError, type TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import * as React from 'react';
import type { HausRouter } from '../../../../server/src/haus-api/router.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { resolveActivationFixture } from './activation-preview.fixture.ts';

export function ActivationPreviewServer({ children }: React.PropsWithChildren) {
    const [queryClient] = React.useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    mutations: { retry: false },
                    queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
                },
            })
    );
    const [client] = React.useState(() =>
        hausTrpc.createClient({ links: [activationFixtureLink] })
    );

    return (
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                {children}
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}

const activationFixtureLink: TRPCLink<HausRouter> =
    () =>
    ({ op }) =>
        observable((observer) => {
            let cancelled = false;

            resolveActivationFixture(op.path, op.input)
                .then((data) => {
                    if (cancelled) {
                        return;
                    }
                    observer.next({ result: { data, type: 'data' } });
                    observer.complete();
                })
                .catch((error: unknown) => {
                    if (!cancelled) {
                        observer.error(TRPCClientError.from(toError(error)));
                    }
                });

            return () => {
                cancelled = true;
            };
        });

function toError(cause: unknown) {
    return (cause instanceof Error ? cause : new Error(String(cause))) satisfies Error;
}
