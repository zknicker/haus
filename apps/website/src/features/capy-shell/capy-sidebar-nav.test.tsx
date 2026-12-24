import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { SidebarNavigateProvider } from '../../hooks/shell/sidebar-navigate.tsx';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { CommandMenuProvider } from '../shell/command-menu-provider.tsx';
import { CapySidebarNav } from './capy-sidebar-nav.tsx';

function render(path: string) {
    const queryClient = new QueryClient();
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <SidebarNavigateProvider>
                        <CommandMenuProvider>
                            <CapySidebarNav serverId="srv_render" slug="render" />
                        </CommandMenuProvider>
                    </SidebarNavigateProvider>
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}

test('the sidebar sections are links a modified click can open elsewhere', () => {
    const links = [...render('/s/render').matchAll(/<a [^>]*href="([^"]+)"/gu)].map(
        (match) => match[1]
    );
    expect(links).toEqual([
        '/s/render/inbox',
        '/s/render/issues',
        '/s/render/artifacts',
        '/s/render/activity',
    ]);
});

test('the section you are on is the current page', () => {
    const html = render('/s/render/activity');
    expect(html.match(/<a [^>]*aria-current="page"[^>]*>/gu)?.join('')).toContain(
        'aria-label="Activity"'
    );
    expect(html.match(/aria-current="page"/gu)).toHaveLength(1);
});

test('Work stays selected on an Issue', () => {
    expect(
        render('/s/render/issues/GEN-1')
            .match(/<a [^>]*aria-current="page"[^>]*>/gu)
            ?.join('')
    ).toContain('aria-label="Work"');
});

test('a Task is current on its own row, not on Work', () => {
    expect(render('/s/render/tasks')).toContain('aria-current="page"');
    expect(render('/s/render/tasks/k3mq7xta')).not.toContain('aria-current="page"');
});
