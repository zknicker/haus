import { afterAll, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const actualHausServer = { ...(await import('../../lib/haus-server.tsx')) };

mock.module('../../lib/haus-server.tsx', () => ({
    ...actualHausServer,
    HausServerProvider: ({ children }: React.PropsWithChildren) => (
        <QueryClientProvider client={new QueryClient()}>
            <div data-testid="haus-server-provider">{children}</div>
        </QueryClientProvider>
    ),
    hausTrpc: {
        server: {
            developmentBootstrap: {
                useMutation: () => ({ mutate: () => undefined }),
            },
        },
        useUtils: () => ({
            server: {
                invalidate: () => undefined,
            },
        }),
    },
}));

mock.module('../auth/sign-in-gate.tsx', () => ({
    SignInGate: ({ children }: React.PropsWithChildren) => (
        <div data-testid="sign-in-gate">{children}</div>
    ),
}));

mock.module('./server-event-listeners.tsx', () => ({
    ServerEventListeners: () => <div data-testid="server-event-listeners" />,
}));

const { HausServerRoutes } = await import('./haus-server-routes.tsx');
mock.restore();

afterAll(() => {
    mock.module('../../lib/haus-server.tsx', () => actualHausServer);
});

test('mounts authenticated Server state inside the sign-in gate', () => {
    const markup = renderToStaticMarkup(<HausServerRoutes />);

    expect(markup).toContain(
        '<div data-testid="sign-in-gate"><div data-testid="haus-server-provider">'
    );
    expect(markup).toContain('server-event-listeners');
});
