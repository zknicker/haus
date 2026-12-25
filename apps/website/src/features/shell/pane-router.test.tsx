import { renderToStaticMarkup } from 'react-dom/server';
import {
    createMemoryRouter,
    Outlet,
    RouterProvider,
    useLocation,
    useParams,
    useRoutes,
} from 'react-router-dom';
import { expect, test } from 'vitest';
import {
    type OpenGesture,
    type OpenGestureEvent,
    openIntentFromEvent,
} from '../../hooks/desktop-panes/open-gesture.ts';
import { openIntentState } from '../../hooks/desktop-panes/pane-navigation.ts';
import { paneLocation, type PaneSide } from '../../hooks/desktop-panes/panes-model.ts';
import { app, paneWindow, serverPath } from '../../test-support/desktop-panes.ts';
import { createPaneNavigator, IsolatedPaneRouter } from './pane-router.tsx';

const noopNavigator = {
    createHref: () => '#',
    go: () => undefined,
    push: () => undefined,
    replace: () => undefined,
};

function PanePage() {
    const location = useLocation();
    const { chatId = '', slug = '' } = useParams();
    return <span>{`${slug}|${chatId}|${location.pathname}${location.search}`}</span>;
}

function PaneRoutes() {
    return useRoutes([{ path: 's/:slug/chats/:chatId', element: <PanePage /> }]);
}

test('each side routes on its own inside the window router, with its own location and params', () => {
    const router = createMemoryRouter(
        [
            {
                path: 's/:slug/*',
                element: (
                    <>
                        <IsolatedPaneRouter
                            entryKey="e1"
                            location="/s/acme/chats/c1?message=m1"
                            navigator={noopNavigator}
                        >
                            <PaneRoutes />
                        </IsolatedPaneRouter>
                        <IsolatedPaneRouter
                            entryKey="e2"
                            location="/s/acme/chats/c2"
                            navigator={noopNavigator}
                        >
                            <PaneRoutes />
                        </IsolatedPaneRouter>
                        <Outlet />
                    </>
                ),
            },
        ],
        { initialEntries: ['/s/acme/inbox'] }
    );

    const markup = renderToStaticMarkup(<RouterProvider router={router} />);

    expect(markup).toContain('acme|c1|/s/acme/chats/c1?message=m1');
    expect(markup).toContain('acme|c2|/s/acme/chats/c2');
});

function splitWindow() {
    const view = paneWindow();
    view.panes.openOnRight(app('chats/c1'));
    const leftServer: unknown[][] = [];
    const navigator = (
        policy: 'page' | 'shell',
        pane: PaneSide,
        gesture: () => OpenGesture = () => 'auto'
    ) =>
        createPaneNavigator({
            current: () => paneLocation(view.panes.store.latest(), pane) ?? app('inbox'),
            gesture,
            pane,
            panes: view.panes,
            policy,
            serverPath,
            windowNavigate: (...args) => leftServer.push(args),
        });
    return { ...view, leftServer, navigator };
}

test('a page navigates its own side, and its files open on the right', () => {
    const { navigator, shown } = splitWindow();
    const page = navigator('page', 'primary');
    page.push('/s/acme/tasks');
    page.replace({ pathname: '/s/acme/tasks', search: '?view=board' });
    expect(shown()).toEqual({
        focused: 'secondary',
        primary: 'inbox [tasks?view=board]',
        secondary: '[chats/c1]',
    });
    page.push('/s/acme/artifacts/a1');
    page.go(-1);
    expect(shown()).toEqual({
        focused: 'secondary',
        primary: '[inbox] tasks?view=board',
        secondary: 'chats/c1 [artifacts/a1]',
    });
});

test('the sidebar goes on the left, even while the right side is in use', () => {
    const { navigator, shown } = splitWindow();
    navigator('shell', 'primary').push('/s/acme/artifacts');
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox [artifacts]',
        secondary: '[chats/c1]',
    });
});

test('a sidebar row or command menu item opens on the right with Command, in a new window with Shift', () => {
    const command = /Mac/u.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };
    const event = (init: Partial<OpenGestureEvent>) => () =>
        openIntentFromEvent({ ctrlKey: false, metaKey: false, type: 'click', ...init });
    const view = splitWindow();
    view.navigator('shell', 'primary', event(command)).push('/s/acme/chats/c2');
    view.navigator('shell', 'primary', event({ ...command, type: 'keydown' })).push(
        '/s/acme/chats/c3'
    );
    view.navigator('shell', 'primary', event({ shiftKey: true })).push('/s/acme/chats/c4');
    expect(view.shown()).toEqual({
        focused: 'secondary',
        primary: '[inbox]',
        secondary: 'chats/c1 chats/c2 [chats/c3]',
    });
    expect(view.newWindows).toEqual(['/s/acme/chats/c4']);
});

test('a click stated in router state (read before an await) wins over the one in flight', () => {
    const { navigator, shown } = splitWindow();
    navigator('page', 'primary').push('/s/acme/chats/c2', openIntentState('right'));
    navigator('shell', 'primary', () => 'right').push('/s/acme/tasks', openIntentState('auto'));
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox [tasks]',
        secondary: 'chats/c1 [chats/c2]',
    });
});

test('a link to Settings on the right side opens it on the left', () => {
    const { navigator, shown } = splitWindow();
    navigator('page', 'secondary').push('/s/acme/settings/repositories');
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox [settings/repositories]',
        secondary: '[chats/c1]',
    });
});

test('paths outside the Server leave the panes for the window router', () => {
    const { leftServer, navigator, shown } = splitWindow();
    const page = navigator('page', 'primary');
    page.push('/s/acmeco/inbox');
    page.replace('/s');
    expect(leftServer).toEqual([
        ['/s/acmeco/inbox', { replace: false }],
        ['/s', { replace: true }],
    ]);
    expect(shown().primary).toBe('[inbox]');
});
