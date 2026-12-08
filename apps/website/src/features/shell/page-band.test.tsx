import { afterAll, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { TabIdContext } from '../../hooks/desktop-tabs/tab-presence.ts';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { PageBand } from './page-band.tsx';
import { ShellTopbar, TopbarProvider } from './shell-topbar.tsx';

const scope = globalThis as Record<string, unknown>;
let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
    scope.SVGElement = class {};
});
afterAll(() => {
    delete scope.SVGElement;
    restoreDom();
});

function TaskBand({ title }: { title: string }) {
    return (
        <PageBand>
            <PageBand.Trail crumbs={[{ href: '/s/acme/tasks', label: 'Tasks' }]} current={title} />
            <PageBand.Nav>
                <span>Views</span>
            </PageBand.Nav>
            <PageBand.Controls>
                <button type="button">{`${title} menu`}</button>
            </PageBand.Controls>
        </PageBand>
    );
}

function DriveBand({ atRoot = false }: { atRoot?: boolean }) {
    return (
        <PageBand>
            <PageBand.Trail
                crumbs={atRoot ? [] : [{ href: '/s/acme/artifacts', label: 'Drive' }]}
                current={atRoot ? 'Drive' : 'Reports'}
                navigates
            />
        </PageBand>
    );
}

function Frame({
    children,
    tabId,
    visible,
}: {
    children: React.ReactNode;
    tabId: string;
    visible: boolean;
}) {
    return (
        <TopbarProvider>
            <React.Activity mode={visible ? 'visible' : 'hidden'}>
                <TabIdContext value={tabId}>
                    <div data-frame={tabId}>
                        <ShellTopbar />
                        {children}
                    </div>
                </TabIdContext>
            </React.Activity>
        </TopbarProvider>
    );
}

async function mount(node: React.ReactNode) {
    const { createRoot } = await import('react-dom/client');
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (next: React.ReactNode) =>
        React.act(() =>
            root.render(<MemoryRouter initialEntries={['/s/acme']}>{next}</MemoryRouter>)
        );
    await render(node);
    return { container, render, unmount: () => React.act(() => root.unmount()) };
}

test('a desktop tab puts its view tabs and controls in its header row, with no title', async () => {
    const view = await mount(
        <Frame tabId="a" visible>
            <TaskBand title="Alpha" />
        </Frame>
    );
    expect(visibleText(view.container)).toEqual(['Views', 'Alpha menu']);
    expect(find(view.container, 'data-tab-row')).toBeNull();
    await view.unmount();
});

test('a trail the page navigates with stays in the desktop header row, from the section down', async () => {
    const view = await mount(
        <Frame tabId="a" visible>
            <DriveBand />
        </Frame>
    );
    expect(textUnder(view.container, 'data-topbar-slot')).toEqual(['Drive', 'Reports']);
    await view.unmount();
});

test('a navigating trail shows the section alone at its root in the desktop header row', async () => {
    const view = await mount(
        <Frame tabId="a" visible>
            <DriveBand atRoot />
        </Frame>
    );
    expect(textUnder(view.container, 'data-topbar-slot')).toEqual(['Drive']);
    await view.unmount();
});

test('the web band keeps Haus ahead of a navigating trail', async () => {
    const view = await mount(
        <TopbarProvider>
            <ShellTopbar />
            <DriveBand atRoot />
        </TopbarProvider>
    );
    expect(textUnder(view.container, 'data-topbar-slot')).toContain('Haus');
    expect(textUnder(view.container, 'data-topbar-slot')).toContain('Drive');
    await view.unmount();
});

test('the web keeps the whole band, trail and controls, in its topbar', async () => {
    const view = await mount(
        <TopbarProvider>
            <ShellTopbar />
            <TaskBand title="Alpha" />
        </TopbarProvider>
    );
    const text = textUnder(view.container, 'data-topbar-slot');
    expect(text).toContain('Tasks');
    expect(text).toContain('Alpha');
    expect(text).toContain('Alpha menu');
    await view.unmount();
});

function textUnder(node: Node, attribute: string) {
    const found = find(node, attribute);
    return found ? visibleText(found) : [];
}

const find: (node: Node, attribute: string) => Node | null = (node, attribute) =>
    (node as Partial<Element>).hasAttribute?.(attribute)
        ? node
        : Array.from(node.childNodes).reduce<Node | null>(
              (match, child) => match ?? find(child, attribute),
              null
          );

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
