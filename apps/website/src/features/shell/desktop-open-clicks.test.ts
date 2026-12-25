import { expect, test } from 'bun:test';
import {
    currentOpenGesture,
    opensPlaceAttribute,
    trackOpenGestures,
} from '../../hooks/desktop-panes/open-gesture.ts';
import { openWithGesture } from '../../hooks/desktop-panes/pane-navigation.ts';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import {
    clickPane,
    elsewhereLink,
    openElsewhereLink,
    preventsMiddlePress,
    relayPlaceClick,
} from './desktop-open-clicks.ts';

const modifier = /Mac/u.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };

function click(init: Partial<MouseEvent>, target: unknown) {
    return {
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: false,
        preventDefault: () => undefined,
        shiftKey: false,
        target,
        type: 'click',
        ...init,
    } as unknown as MouseEvent;
}

function element(attributes: Record<string, string>, onClick: () => void = () => undefined) {
    const self = {
        click: onClick,
        closest: (selector: string) =>
            Object.keys(attributes).some((name) => selector.includes(name)) ? self : null,
        getAttribute: (name: string) => attributes[name] ?? null,
    };
    return self;
}

const middle = { button: 1, type: 'auxclick' };
const anchor = (href: string) => element({ href });
const link = (init: Partial<MouseEvent>, target: unknown) =>
    elsewhereLink(click(init, target), '/s/acme');

test('Command- and middle-click take an in-Server link to the right; Shift to a new window', () => {
    const path = '/s/acme/chats/c2';
    expect(link(modifier, anchor(`#${path}`))).toEqual({ gesture: 'right', path });
    expect(link(middle, anchor(path))).toEqual({ gesture: 'right', path });
    expect(link({ shiftKey: true }, anchor(path))).toEqual({ gesture: 'newWindow', path });
});

test('a list row with an address answers a middle-click, and handles Command-click itself', () => {
    const row = element({ 'data-href': '/s/acme/inbox' });
    expect(link(middle, row)).toEqual({ gesture: 'right', path: '/s/acme/inbox' });
    expect(link(modifier, row)).toBeNull();
});

test('plain clicks, handled clicks and links that leave the Server are left alone', () => {
    expect(link({}, anchor('/s/acme/inbox'))).toBeNull();
    expect(link({ ...modifier, defaultPrevented: true }, anchor('/s/acme/inbox'))).toBeNull();
    expect(link({ ...modifier, button: 2, type: 'auxclick' }, anchor('/s/acme/inbox'))).toBeNull();
    expect(link(modifier, anchor('https://example.com'))).toBeNull();
    expect(link(modifier, anchor('/s/acmeco/inbox'))).toBeNull();
});

test('a link taken elsewhere leaves the page it was clicked in', () => {
    const { newWindows, panes, shown } = paneWindow();
    openElsewhereLink(panes, { gesture: 'right', path: '/s/acme/chats/c1' });
    openElsewhereLink(panes, { gesture: 'newWindow', path: '/s/acme/chats/c2' });
    expect(shown()).toEqual({
        focused: 'secondary',
        primary: '[inbox]',
        secondary: '[chats/c1]',
    });
    expect(newWindows).toEqual(['/s/acme/chats/c2']);
});

test('a click knows the side it is in; window chrome is in neither', () => {
    expect(clickPane(click({}, element({ 'data-desktop-pane': 'secondary' })))).toBe('secondary');
    expect(clickPane(click({}, element({ href: '/s/acme/inbox' })))).toBeNull();
});

test('middle-click on a plain onClick button that opens a page (an Inbox row) opens it on the right', () => {
    const listeners = new Map<string, (event: Event) => void>();
    const uninstall = trackOpenGestures({
        addEventListener: (type: string, listener: (event: Event) => void) =>
            listeners.set(type, listener),
        removeEventListener: (type: string) => listeners.delete(type),
    } as unknown as Window);
    const { panes, shown } = paneWindow();
    const row = element({ [opensPlaceAttribute]: '' }, () =>
        openWithGesture(panes, 'primary', app('chats/c1'), currentOpenGesture())
    );
    const auxclick = click({ ...middle, isTrusted: true }, row);
    listeners.get('auxclick')?.(auxclick);
    expect(preventsMiddlePress(auxclick)).toBe(true);
    expect(relayPlaceClick(auxclick)).toBe(true);
    expect(relayPlaceClick(click(middle, element({})))).toBe(false);
    uninstall();
    expect(shown()).toEqual({
        focused: 'secondary',
        primary: '[inbox]',
        secondary: '[chats/c1]',
    });
});
