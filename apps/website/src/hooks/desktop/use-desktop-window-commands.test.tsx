import { afterAll, beforeAll, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { DesktopPanesContext } from '../desktop-panes/desktop-panes-context.ts';
import { usePaneShortcuts } from '../desktop-panes/use-pane-shortcuts.ts';
import { useDesktopWindowCommands } from './use-desktop-window-commands.ts';

const scope = globalThis as Record<string, unknown>;
let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
});
afterAll(() => {
    delete scope.hausDesktop;
    restoreDom();
});

function Panes() {
    usePaneShortcuts();
    return null;
}

function AppWindow({ children }: { children?: React.ReactNode }) {
    useDesktopWindowCommands();
    return children;
}

test('Close shuts the side in use, then the window once one page is left', async () => {
    let windowsClosed = 0;
    let requestClose = () => undefined as void;
    scope.hausDesktop = {
        closeWindow: async () => {
            windowsClosed += 1;
        },
        onBrowserShortcut: () => () => undefined,
        onCloseWindowRequest: (listener: () => void) => {
            requestClose = listener;
            return () => undefined;
        },
    };
    const { panes, shown } = paneWindow();
    panes.openOnRight(app('chats/c1'));
    panes.focusPane('primary');
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(document.createElement('div'));
    await React.act(() =>
        root.render(
            <AppWindow>
                <QueryClientProvider client={new QueryClient()}>
                    <DesktopPanesContext value={panes}>
                        <Panes />
                    </DesktopPanesContext>
                </QueryClientProvider>
            </AppWindow>
        )
    );

    requestClose();
    expect(shown()).toEqual({ focused: 'primary', primary: '[chats/c1]', secondary: null });
    expect(windowsClosed).toBe(0);
    requestClose();
    expect(shown().primary).toBe('[chats/c1]');
    expect(windowsClosed).toBe(1);

    panes.openOnRight(app('chats/c2'));
    await React.act(() => root.render(<AppWindow />));
    requestClose();
    expect(shown().secondary).toBe('[chats/c2]');
    expect(windowsClosed).toBe(2);
    await React.act(() => root.unmount());
});
