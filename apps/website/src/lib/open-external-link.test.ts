import { expect, test } from 'bun:test';
import { opensInHaus } from './open-external-link.ts';

test('web links open in a Haus tab, except GitHub, which is signed out there', () => {
    expect(opensInHaus('https://preview.example.com/settings')).toBe(true);
    expect(opensInHaus('http://localhost:3000')).toBe(true);
    expect(opensInHaus('https://github.com/acme/api/actions/runs/1')).toBe(false);
    expect(opensInHaus('https://gist.github.com/octo/1')).toBe(false);
    expect(opensInHaus('mailto:octo@example.com')).toBe(false);
});
