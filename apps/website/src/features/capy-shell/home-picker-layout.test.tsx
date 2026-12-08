import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { Outlet, Route, Routes } from 'react-router-dom';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import {
    chat,
    createTranscriptHarness,
    installTranscriptBrowserStubs,
} from '../../test-support/transcript-render-harness.tsx';
import { CapyHomePage } from './home-page.tsx';

installKeptChatViewTestDom();
let restoreStubs: () => void;
const scope = globalThis as Record<string, unknown>;
const observers = ['MutationObserver', 'ResizeObserver'] as const;
const savedObservers = observers.map((name) => scope[name]);
beforeAll(() => {
    restoreStubs = installTranscriptBrowserStubs();
    for (const name of observers) {
        scope[name] = class {
            disconnect() {}
            observe() {}
            unobserve() {}
        };
    }
});
afterAll(() => {
    restoreStubs();
    observers.forEach((name, index) => {
        scope[name] = savedObservers[index];
    });
});
let unmount: (() => unknown) | null = null;
afterEach(async () => {
    await unmount?.();
    unmount = null;
});

test('the Machine, model and repo pickers sit under the composer, with the send button staying in the card', async () => {
    const harness = createTranscriptHarness();
    harness.setChats([chat('cht_eng', { participantAgentIds: ['agt_blippy'] })]);
    harness.utils.project.list.setData({ serverId: 'srv_render' }, [
        { chatId: 'cht_eng', name: 'eng' },
    ] as never);
    const server = { id: 'srv_render', role: 'member', slug: 'render' };
    const view = await harness.mount(
        <Routes>
            <Route element={<Outlet context={{ server }} />}>
                <Route
                    element={<CapyHomePage canManage={false} serverId="srv_render" slug="render" />}
                    path="*"
                />
            </Route>
        </Routes>
    );
    unmount = view.unmount;
    const composer = () => within(view.container, 'home-composer')[0];
    const pickersIn = (part: string) =>
        within(composer(), part).flatMap((node) => within(node, 'inline-select__trigger'));

    expect(pickersIn('prompt-input__toolbar')).toHaveLength(0);
    expect(pickersIn('home-composer__pickers')).toHaveLength(2);
    expect(
        within(composer(), 'home-composer__pickers').flatMap((node) =>
            within(node, 'model-selector__trigger')
        )
    ).toHaveLength(1);
    expect(
        within(composer(), 'prompt-input__toolbar').flatMap((node) =>
            within(node, 'prompt-input__send')
        )
    ).toHaveLength(1);
    expect(within(composer(), 'home-composer__project')).toHaveLength(1);
});

function within(root: Node | undefined, className: string) {
    const found: Element[] = [];
    const pending = [...(root?.childNodes ?? [])];
    for (let node = pending.shift(); node; node = pending.shift()) {
        if ('getAttribute' in node) {
            const element = node as Element;
            if (element.getAttribute('class')?.split(' ').includes(className)) {
                found.push(element);
            }
            pending.push(...element.childNodes);
        }
    }
    return found;
}
