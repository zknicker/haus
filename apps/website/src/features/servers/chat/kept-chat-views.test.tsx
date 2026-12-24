import { afterAll, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import type { Root } from 'react-dom/client';
import { PaneContext, usePanePresence } from '../../../hooks/desktop-panes/pane-presence.ts';
import { useDesktopPageOpeners } from '../../../hooks/desktop-panes/use-desktop-page-openers.ts';
import { installFakeDom } from '../../../test-support/fake-dom.ts';
import { PageTopbar, ShellTopbar, TopbarProvider } from '../../shell/shell-topbar.tsx';
import { KeptChatViews, keepChatView } from './kept-chat-views.tsx';

let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
});
afterAll(() => restoreDom());

test('keepChatView keeps render order stable and evicts the least recent chat', () => {
    let kept = keepChatView(null, { chatId: 'a', serverId: 's' }, 3);
    for (const chatId of ['b', 'c', 'a']) {
        kept = keepChatView(kept, { chatId, serverId: 's' }, 3);
    }
    expect(kept.order).toEqual(['a', 'b', 'c']);
    expect(kept.recency).toEqual(['a', 'c', 'b']);

    kept = keepChatView(kept, { chatId: 'd', serverId: 's' }, 3);
    expect(kept.order).toEqual(['a', 'c', 'd']);
    expect(keepChatView(kept, { chatId: 'd', serverId: 's' }, 3)).toBe(kept);
    expect(keepChatView(kept, { chatId: 'd', serverId: 'other' }, 3).order).toEqual(['d']);
});

const mounts: Record<string, number> = {};
const readMarks: string[] = [];
const shownByChat: Record<string, boolean> = {};

function FakeChatView({ chatId }: { chatId: string }) {
    React.useState(() => {
        mounts[chatId] = (mounts[chatId] ?? 0) + 1;
        return null;
    });
    const { shown } = usePanePresence();
    shownByChat[chatId] = shown;
    React.useEffect(() => {
        if (shown) {
            readMarks.push(chatId);
        }
    }, [chatId, shown]);
    return <div data-chat={chatId} />;
}

test('returning to a kept chat reveals its view without remounting, and a hidden view marks nothing read', async () => {
    const { act } = React;
    const { createRoot } = await import('react-dom/client');
    const container = document.createElement('div');
    let root: Root | null = null;
    const show = (chatId: string) =>
        act(() => {
            root ??= createRoot(container);
            root.render(
                <KeptChatViews
                    chatId={chatId}
                    renderChat={(id) => <FakeChatView chatId={id} />}
                    serverId="s"
                />
            );
        });

    await show('a');
    await show('b');
    expect(shownByChat).toEqual({ a: false, b: true });
    expect(readMarks).toEqual(['a', 'b']);

    readMarks.length = 0;
    await show('a');
    expect(mounts).toEqual({ a: 1, b: 1 });
    expect(shownByChat).toEqual({ a: true, b: false });
    expect(readMarks).toEqual(['a']);

    await act(() => root?.unmount());
});

test('a hidden kept view takes its band (a portal) off screen in the same commit', async () => {
    const { act } = React;
    const { createRoot } = await import('react-dom/client');
    const container = document.createElement('div');
    const root = createRoot(container);
    const show = (chatId: string) =>
        act(() =>
            root.render(
                <PaneContext value="primary">
                    <TopbarProvider>
                        <ShellTopbar />
                        <KeptChatViews
                            chatId={chatId}
                            renderChat={(id) => (
                                <PageTopbar>
                                    <h1>{id}</h1>
                                </PageTopbar>
                            )}
                            serverId="s"
                        />
                    </TopbarProvider>
                </PaneContext>
            )
        );

    await show('a');
    expect(visibleBands(container)).toEqual(['a']);
    await show('b');
    expect(visibleBands(container)).toEqual(['b']);
    await show('a');
    expect(visibleBands(container)).toEqual(['a']);

    await act(() => root.unmount());
});

const visibleBands: (node: Node, hidden?: boolean) => string[] = (node, hidden = false) => {
    const element = node as Partial<HTMLElement>;
    const off =
        hidden || Boolean(element.hasAttribute?.('hidden')) || element.style?.display === 'none';
    if (node.nodeName === 'H1') {
        return off ? [] : [node.textContent ?? ''];
    }
    return Array.from(node.childNodes, (child) => visibleBands(child, off)).flat();
};

const openerRenders: Record<string, number> = {};

const PaneReader = React.memo(function PaneReader({ chatId }: { chatId: string }) {
    useDesktopPageOpeners();
    openerRenders[chatId] = (openerRenders[chatId] ?? 0) + 1;
    return null;
});

test('showing or hiding a kept view does not re-render what reads its side', async () => {
    const { act } = React;
    const { createRoot } = await import('react-dom/client');
    const container = document.createElement('div');
    const root = createRoot(container);
    const show = (chatId: string) =>
        act(() =>
            root.render(
                <PaneContext value="primary">
                    <KeptChatViews
                        chatId={chatId}
                        renderChat={(id) => <PaneReader chatId={id} />}
                        serverId="s"
                    />
                </PaneContext>
            )
        );

    await show('a');
    await show('b');
    await show('a');
    expect(openerRenders).toEqual({ a: 1, b: 1 });

    await act(() => root.unmount());
});
