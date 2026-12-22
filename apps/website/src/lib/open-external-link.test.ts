import { expect, test } from 'bun:test';
import { opensInBrowserTab } from './open-external-link.ts';

test('web links open in a Haus tab, except GitHub, which is signed out there', () => {
    expect(opensInBrowserTab('https://preview.example.com/settings')).toBe(true);
    expect(opensInBrowserTab('http://localhost:3000')).toBe(true);
    expect(opensInBrowserTab('https://github.com/acme/api/actions/runs/1')).toBe(false);
    expect(opensInBrowserTab('https://gist.github.com/octo/1')).toBe(false);
    expect(opensInBrowserTab('mailto:octo@example.com')).toBe(false);
});
