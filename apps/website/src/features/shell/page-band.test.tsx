import { afterAll, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DesktopPanesContext } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { PaneContext } from '../../hooks/desktop-panes/pane-presence.ts';
import type { PaneSide } from '../../hooks/desktop-panes/panes-model.ts';
import { paneWindow } from '../../test-support/desktop-panes.ts';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { PageBand } from './page-band.tsx';
import { ShellTopbar, TopbarProvider } from './shell-topbar.tsx';

let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
});
afterAll(() => restoreDom());

function TaskBand({ title }: { title: string }) {
    return (
        <PageBand>
            <PageBand.Trail crumbs={[{ href: '/s/acme/tasks', label: 'Tasks' }]} current={title} />
            <PageBand.Controls>
                <button type="button">{`${title} menu`}</button>
            </PageBand.Controls>
        </PageBand>
    );
}

function Side({ children, pane }: { children: React.ReactNode; pane: PaneSide }) {
    return (
        <TopbarProvider>
            <PaneContext value={pane}>
                <div data-side={pane}>
                    <ShellTopbar />
                    {children}
                </div>
            </PaneContext>
        </TopbarProvider>
    );
}

async function mount(node: React.ReactNode) {
    const { createRoot } = await import('react-dom/client');
    const container = document.createElement('div');
    const root = createRoot(container);
    await React.act(() =>
        root.render(
            <MemoryRouter initialEntries={['/s/acme']}>
                <Routes>
                    <Route element={node} path="s/:slug" />
                </Routes>
            </MemoryRouter>
        )
    );
    return { container, unmount: () => React.act(() => root.unmount()) };
}

test('each side of a desktop window heads its own page, and only the right one closes', async () => {
    const { panes } = paneWindow();
    const view = await mount(
        <DesktopPanesContext value={panes}>
            <Side pane="primary">
                <TaskBand title="Alpha" />
            </Side>
            <Side pane="secondary">
                <TaskBand title="Beta" />
            </Side>
        </DesktopPanesContext>
    );
    const left = find(view.container, 'data-side', 'primary');
    const right = find(view.container, 'data-side', 'secondary');
    expect(bandText(left)).toEqual(['Haus', 'Tasks', 'Alpha', 'Alpha menu']);
    expect(bandText(right)).toEqual(['Haus', 'Tasks', 'Beta', 'Beta menu']);
    expect(find(left, 'aria-label', 'Close right side')).toBeNull();
    expect(find(right, 'aria-label', 'Close right side')).not.toBeNull();
    await view.unmount();
});

test('a page heads the same band on the web', async () => {
    const view = await mount(
        <TopbarProvider>
            <ShellTopbar />
            <TaskBand title="Alpha" />
        </TopbarProvider>
    );
    expect(bandText(view.container)).toEqual(['Haus', 'Tasks', 'Alpha', 'Alpha menu']);
    await view.unmount();
});

function bandText(node: Node | null) {
    const band = find(node, 'data-topbar-slot');
    return band ? visibleText(band) : [];
}

const find: (node: Node | null, attribute: string, value?: string) => Node | null = (
    node,
    attribute,
    value = ''
) => {
    if (!node) {
        return null;
    }
    return (node as Partial<Element>).getAttribute?.(attribute) === value
        ? node
        : Array.from(node.childNodes).reduce<Node | null>(
              (match, child) => match ?? find(child, attribute, value),
              null
          );
};

const visibleText: (node: Node, hidden?: boolean) => string[] = (node, hidden = false) => {
    const element = node as Partial<HTMLElement>;
    const off =
        hidden || Boolean(element.hasAttribute?.('hidden')) || element.style?.display === 'none';
    if (node.nodeType === 3) {
        const text = node.textContent?.trim() ?? '';
        return off || text === '' ? [] : [text];
    }
    return Array.from(node.childNodes, (child) => visibleText(child, off)).flat();
};
