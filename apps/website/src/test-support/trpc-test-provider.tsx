import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpBatchLink } from '@trpc/client';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hausTrpc } from '../lib/haus-server.tsx';

export function TrpcTestProvider({
    children,
    queryClient = new QueryClient(),
}: {
    children: ReactNode;
    queryClient?: QueryClient;
}) {
    const client = hausTrpc.createClient({
        links: [httpBatchLink({ url: 'http://127.0.0.1:1/trpc' })],
    });
    return (
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                {children}
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}

export function renderWithTrpc(node: ReactNode, queryClient?: QueryClient): string {
    return renderToStaticMarkup(
        <TrpcTestProvider queryClient={queryClient}>{node}</TrpcTestProvider>
    );
}
