import { describe, expect, test } from 'bun:test';
import { getChannelColorTheme } from './channel-color-options.ts';

describe('channel color options', () => {
    test('resolves a stored preset id case-insensitively', () => {
        expect(getChannelColorTheme('Green')).toEqual({
            darkValue: '#4ade80',
            lightValue: '#16a34a',
        });
    });

    test('leaves an unknown color as its own theme', () => {
        expect(getChannelColorTheme('#22c55e')).toEqual({
            darkValue: '#22c55e',
            lightValue: '#22c55e',
        });
    });
});
