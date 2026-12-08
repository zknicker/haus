import { expect, test } from 'bun:test';
import { recommendedPresets } from './connection-presets.ts';

test('a preset is recommended until the Server has its account, and GitHub never is', () => {
    const ids = (connections: { preset: string | null }[]) =>
        recommendedPresets(connections as never).map((preset) => preset.id);
    const offered = ids([]);
    const connected = ids([{ preset: 'factory' }, { preset: 'kittl' }, { preset: null }]);

    expect(offered.filter((id) => !connected.includes(id))).toEqual(['factory', 'kittl']);
    expect(offered).not.toContain('github');
});
