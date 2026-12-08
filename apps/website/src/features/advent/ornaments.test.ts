import { expect, test } from 'bun:test';
import { adventFacts } from '@haus/api';
import { factOrnament, ornamentArt } from './ornaments.ts';

test('each of the 24 facts shows a different ornament with painted art', () => {
    const ornaments = adventFacts.map((fact) => factOrnament[fact]);

    expect(new Set(ornaments).size).toBe(24);
    expect(ornaments.filter((ornament) => typeof ornamentArt[ornament] !== 'string')).toEqual([]);
});
