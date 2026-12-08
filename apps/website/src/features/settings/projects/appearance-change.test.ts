import { expect, test } from 'bun:test';
import { appearanceChange } from './appearance-change.ts';

test('a pick saves only the field that changed, a cleared field as null, and nothing when unchanged', () => {
    const saved = { color: 'blue', icon: 'rocket' };
    const afterColor = { color: 'green', icon: 'rocket' };

    expect(appearanceChange(saved, afterColor)).toEqual({ color: 'green' });
    expect(appearanceChange(afterColor, { color: 'green', icon: 'leaf' })).toEqual({
        icon: 'leaf',
    });
    expect(appearanceChange(saved, { color: null, icon: 'rocket' })).toEqual({ color: null });
    expect(appearanceChange(saved, saved)).toEqual({});
});
