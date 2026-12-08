import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpBatchLink } from '@trpc/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hausTrpc, type ServerSummary } from '../../../lib/haus-server.tsx';
import { ServersSettingsView } from './page.tsx';

const servers: ServerSummary[] = [
    { displayName: 'Haus HQ', id: 'server-1', role: 'owner', slug: 'haus-hq' },
    { displayName: 'Side Quest', id: 'server-2', role: 'member', slug: 'side-quest' },
];

describe('ServersSettingsView', () => {
    test('lists the Servers you belong to and marks the one you are in', () => {
        const markup = render(servers, '/s/haus-hq/settings/servers');

        expect(markup).toContain('Haus HQ');
        expect(markup).toContain('/side-quest');
        expect(markup).toContain('href="/s/side-quest"');
        expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    });

    test('offers one Add Server menu with no Server list to hang it off', () => {
        const markup = render([], '/s/haus-hq/settings/servers');

        expect(markup).toContain('Add Server');
        expect(markup).toContain('aria-haspopup="true"');
    });

    test('stays blank while the Server list is still loading', () => {
        const markup = render(undefined, '/s/haus-hq/settings/servers');

        expect(markup).not.toContain('href="/s/');
    });
});

function render(list: ServerSummary[] | undefined, path: string) {
    const queryClient = new QueryClient();
    const client = hausTrpc.createClient({
        links: [httpBatchLink({ url: 'http://127.0.0.1:1/trpc' })],
    });

    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <ServersSettingsView servers={list} />
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
