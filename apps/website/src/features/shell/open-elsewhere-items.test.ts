import { describe, expect, it } from 'bun:test';
import { openInNewWindowKey, openOnRightKey, runElsewhereItem } from './open-elsewhere-items.tsx';

describe('a sidebar row menu’s open items', () => {
    it('do nothing on the web, which has one page per browser tab', () => {
        expect(runElsewhereItem(null, openInNewWindowKey, '/s/demo/chats/c1')).toBe(false);
    });

    it('open the row on the right or in its own window', () => {
        const calls: unknown[][] = [];
        const openers = {
            openInNewWindow: (...args: unknown[]) => calls.push(['openInNewWindow', ...args]),
            openOnRight: (...args: unknown[]) => calls.push(['openOnRight', ...args]),
        };
        const path = '/s/demo/chats/c1';
        expect(runElsewhereItem(openers, openInNewWindowKey, path)).toBe(true);
        expect(runElsewhereItem(openers, openOnRightKey, path)).toBe(true);
        expect(runElsewhereItem(openers, 'rename', path)).toBe(false);
        expect(calls).toEqual([
            ['openInNewWindow', path],
            ['openOnRight', { kind: 'app', path }],
        ]);
    });
});
