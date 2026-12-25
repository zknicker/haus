import { expect, test } from 'bun:test';
import {
    closePane,
    type DesktopPanesState,
    type PageHistory,
    type PageLocation,
} from '../desktop-panes/panes-model.ts';
import {
    browserOpenGesture,
    focusedViewId,
    keptViewIds,
    newBrowserLocation,
    paneOfView,
    paneShowingView,
} from './browser-view-panes.ts';

const web = (viewId: string) =>
    ({
        kind: 'browser',
        title: viewId,
        url: `https://${viewId}.example/`,
        viewId,
    }) satisfies PageLocation;
const chat: PageLocation = { kind: 'app', path: '/s/haus/chats/general' };

function visited(frameId: string, locations: PageLocation[], index = locations.length - 1) {
    return {
        frameId,
        entries: locations.map((location, key) => ({ key: `${key}`, location, pageState: {} })),
        index,
    } satisfies PageHistory;
}

const state: DesktopPanesState = {
    focusedPane: 'secondary',
    primary: visited('left', [chat, web('forward')], 0),
    secondary: visited('right', [web('docs')]),
};

test('views map to the pane showing them, and a pane history keeps its views', () => {
    expect(paneShowingView(state, 'docs')).toBe('secondary');
    expect(paneShowingView(state, 'forward')).toBeNull();
    expect(keptViewIds(state)).toEqual(new Set(['forward', 'docs']));
});

test('a long run of web pages keeps only the ones nearest the page on screen', () => {
    const pages = Array.from({ length: 30 }, (_, index) => web(`p${index}`));
    const primary = visited('left', pages, 20);
    expect(keptViewIds({ focusedPane: 'primary', primary, secondary: null })).toEqual(
        new Set(['p20', 'p19', 'p21', 'p18', 'p22'])
    );
});

test('a running app belongs to the side whose panel shows it, wherever that side moves', () => {
    const held = new Map([
        ['app-left', 'left'],
        ['app-right', 'right'],
        ['app-gone', 'closed'],
    ]);
    expect(paneOfView(state, held, 'app-left')).toBe('primary');
    expect(paneOfView(state, held, 'app-right')).toBe('secondary');
    expect(paneOfView(state, held, 'app-gone')).toBeNull();
    expect(paneOfView(state, held, 'docs')).toBe('secondary');
    const alone = closePane(state, 'primary');
    expect(paneOfView(alone, held, 'app-right')).toBe('primary');
});

test('the focused pane’s web page takes page actions', () => {
    expect(focusedViewId(state)).toBe('docs');
    expect(focusedViewId({ ...state, focusedPane: 'primary' })).toBeNull();
});

test('a new web location gets its own view and a host title', () => {
    const url = 'https://docs.example/a?response_type=code&scope=read%2Cwrite#section';
    const location = newBrowserLocation(url);
    expect(location).toMatchObject({ kind: 'browser', title: 'docs.example', url });
    expect(location.viewId).not.toBe(newBrowserLocation('https://docs.example/a').viewId);
    expect(newBrowserLocation(url, 'popup-1').viewId).toBe('popup-1');
});

test("a page's background open goes to the right, any other is a plain open", () => {
    const request = { background: true, openerId: 'v1', url: 'https://example.com/', viewId: null };
    expect(browserOpenGesture(request)).toBe('right');
    expect(browserOpenGesture({ ...request, background: false })).toBe('auto');
});
