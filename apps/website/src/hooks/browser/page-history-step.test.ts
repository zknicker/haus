import { describe, expect, test } from 'bun:test';
import type { BrowserTab } from '../../lib/desktop-browser.ts';
import { app, paneWindow, web } from '../../test-support/desktop-panes.ts';
import { paneHistorySteps } from '../desktop-panes/use-pane-history.ts';
import type { BrowserViews } from './browser-views-context.ts';
import { stepPageHistory } from './page-history-step.ts';

function browsing(view: Pick<BrowserTab, 'canGoBack' | 'canGoForward'>) {
    const window = paneWindow();
    window.panes.openOnRight(app('chats/c1'));
    window.panes.open('secondary', web('docs'));
    const commands: unknown[] = [];
    const views: BrowserViews = {
        command: (command) => commands.push(command),
        find: {} as BrowserViews['find'],
        history: [],
        ready: true,
        views: new Map([['docs', { ...view, id: 'docs' } as BrowserTab]]),
    };
    const step = (direction: 'back' | 'forward') =>
        stepPageHistory({ direction, pane: 'secondary', panes: window.panes, views });
    return { ...window, commands, step, views };
}

describe('Back and Forward', () => {
    test('walk a web page through its own history first', () => {
        const { commands, shown, step } = browsing({ canGoBack: true, canGoForward: true });
        step('back');
        step('forward');
        expect(commands).toEqual([
            { action: 'back', id: 'docs', kind: 'navigate' },
            { action: 'forward', id: 'docs', kind: 'navigate' },
        ]);
        expect(shown().secondary).toBe('chats/c1 [web:docs]');
    });

    test('past the start of the web page, return to the page before it', () => {
        const { commands, shown, step } = browsing({ canGoBack: false, canGoForward: false });
        step('forward');
        expect(shown().secondary).toBe('chats/c1 [web:docs]');
        step('back');
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: '[chats/c1] web:docs',
        });
        step('back');
        step('forward');
        expect(shown().secondary).toBe('chats/c1 [web:docs]');
        expect(commands).toEqual([]);
    });

    test('are offered for the side in use', () => {
        const { panes, views } = browsing({ canGoBack: false, canGoForward: true });
        const offered = () => paneHistorySteps(panes.store.latest(), views.views);
        expect(offered()).toEqual({ back: true, forward: true });
        panes.focusPane('primary');
        expect(offered()).toEqual({ back: false, forward: false });
    });
});
