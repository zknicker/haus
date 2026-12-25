import { describe, expect, test } from 'bun:test';
import type { PaneSide } from '../desktop-panes/panes-model.ts';
import { webLinkOpen } from './use-browser-workspace-links.ts';

const base = 'http://localhost:43444/#/s/acme/inbox';
const command = /Mac/u.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };

function anchor(
    href: string,
    target: string | null = '_blank',
    pane: PaneSide | null = 'secondary'
) {
    const element = {
        getAttribute: (name: string) =>
            name === 'href' ? href : name === 'target' ? target : null,
    };
    const frame = {
        getAttribute: (name: string) => (name === 'data-desktop-pane' ? pane : null),
    };
    return {
        closest: (selector: string) => {
            if (selector === 'a[href]') {
                return element;
            }
            return selector.includes('[data-desktop-pane]') && pane ? frame : null;
        },
    };
}

function event(init: Partial<MouseEvent>, target: unknown = anchor('https://example.com/a')) {
    return {
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: false,
        shiftKey: false,
        target,
        type: 'click',
        ...init,
    } as MouseEvent;
}

describe('webLinkOpen', () => {
    test('a plain click is a plain open; Command and middle go right, Shift a new window', () => {
        const link = { from: 'secondary', url: 'https://example.com/a' } as const;
        expect(webLinkOpen(event({}), base)).toEqual({ ...link, gesture: 'auto' });
        expect(webLinkOpen(event(command), base)).toEqual({ ...link, gesture: 'right' });
        expect(webLinkOpen(event({ button: 1, type: 'auxclick' }), base)).toEqual({
            ...link,
            gesture: 'right',
        });
        expect(webLinkOpen(event({ shiftKey: true }), base)).toEqual({
            ...link,
            gesture: 'newWindow',
        });
    });

    test('a link opens from the side it is on; window chrome is on neither', () => {
        const from = (pane: PaneSide | null) =>
            webLinkOpen(event({}, anchor('https://example.com/a', '_blank', pane)), base)?.from;
        expect(from('primary')).toBe('primary');
        expect(from('secondary')).toBe('secondary');
        expect(from(null)).toBeNull();
    });

    test('in-App links, other schemes, other buttons, and handled clicks are left alone', () => {
        expect(webLinkOpen(event({}, anchor('#/s/acme/tasks', null)), base)).toBeNull();
        expect(webLinkOpen(event({}, anchor('mailto:hi@example.com')), base)).toBeNull();
        expect(webLinkOpen(event({ button: 2, type: 'auxclick' }), base)).toBeNull();
        expect(webLinkOpen(event({ button: 1 }), base)).toBeNull();
        expect(webLinkOpen(event({ defaultPrevented: true }), base)).toBeNull();
        expect(webLinkOpen(event({}, { closest: () => null }), base)).toBeNull();
    });

    test('an off-origin link opens even without target=_blank', () => {
        expect(webLinkOpen(event({}, anchor('https://example.org/', null)), base)).toEqual({
            from: 'secondary',
            gesture: 'auto',
            url: 'https://example.org/',
        });
    });
});
