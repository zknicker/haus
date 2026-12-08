import { expect, test } from 'bun:test';
import { Sidebar } from '@heroui-pro/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ShellSidebar, ShellSidebarPage, ShellSidebarPageContent } from './shell-sidebar.tsx';
import { SidebarBackToChatRow } from './sidebar-settings-action.tsx';

test('renders only the active sidebar page so route changes are instant', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter>
            <Sidebar.Provider>
                <ShellSidebar activePage="server" slug="dev">
                    <ShellSidebarPage ariaLabel="Server" value="server">
                        Server
                    </ShellSidebarPage>
                    <ShellSidebarPage ariaLabel="Tasks" value="tasks">
                        Tasks
                    </ShellSidebarPage>
                    {null}
                </ShellSidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );

    expect(markup).toContain('aria-label="Server"');
    expect(markup).toContain('Server');
    expect(markup).not.toContain('Tasks');
});

test('keeps shared footer presentation outside the active sidebar page', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter>
            <Sidebar.Provider>
                <ShellSidebar activePage="tasks" footer="Working" slug="dev">
                    <ShellSidebarPage ariaLabel="Server" value="server">
                        Server
                    </ShellSidebarPage>
                    <ShellSidebarPage ariaLabel="Tasks" value="tasks">
                        Tasks
                    </ShellSidebarPage>
                </ShellSidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );

    expect(markup).toContain('Tasks');
    expect(markup.slice(markup.indexOf('data-slot="sidebar-footer"'))).toContain('Working');
});

test('mounts no footer with nothing in it', () => {
    expect(sidebarMarkup()).not.toContain('data-slot="sidebar-footer"');
});

test('stands a sidebar page on its own navigation, with no header band', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter>
            <Sidebar.Provider>
                <Sidebar>
                    <ShellSidebarPageContent>Content</ShellSidebarPageContent>
                </Sidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );

    expect(markup).toContain('data-slot="sidebar-content"');
    expect(markup).not.toContain('data-slot="sidebar-header"');
});

test('leads the web strip with the Haus mark', () => {
    const markup = sidebarMarkup();
    const strip = markup.slice(markup.indexOf('app-shell-titlebar-strip'));

    expect(strip).toContain('app-shell-titlebar-mark');
    expect(markup).toContain('haus-ghost--iridescent');
    expect(markup).toContain('haus-ghost--animated');
    expect(markup).not.toContain('haus-ghost--lively');
    const mark = strip.slice(0, strip.indexOf('</a>'));
    expect(mark).toMatch(/<a [^>]*aria-label="Haus"/);
    expect(mark).toContain('href="/s/dev"');
    expect(mark).toContain('aria-hidden="true"');
    expect(mark).not.toContain('tabindex="-1"');
});

test('leaves the macOS desktop strip to the traffic lights', () => {
    const markup = onMacosDesktop(sidebarMarkup);
    const strip = markup.slice(markup.indexOf('app-shell-titlebar-strip'));

    expect(strip).not.toContain('app-shell-titlebar-mark');
    expect(markup).not.toContain('haus-ghost');
});

test('labels back navigation from settings by where it returns', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter>
            <Sidebar.Provider>
                <Sidebar>
                    <SidebarBackToChatRow onBack={null} route="/s/dev/chats/general" />
                </Sidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );

    expect(markup).toContain('>Settings</span>');
    expect(markup).not.toContain('Back to chat</span>');
});

function onMacosDesktop<T>(run: () => T): T {
    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
            documentElement: {
                classList: { contains: (token: string) => token === 'macos-electron' },
            },
        },
    });
    try {
        return run();
    } finally {
        Reflect.deleteProperty(globalThis, 'document');
    }
}

function sidebarMarkup() {
    return renderToStaticMarkup(
        <MemoryRouter>
            <Sidebar.Provider>
                <ShellSidebar activePage="tasks" slug="dev">
                    <ShellSidebarPage ariaLabel="Tasks" value="tasks">
                        Tasks
                    </ShellSidebarPage>
                </ShellSidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );
}
