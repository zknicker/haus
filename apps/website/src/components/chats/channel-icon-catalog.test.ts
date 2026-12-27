import { describe, expect, test } from 'bun:test';
import type { IconSvgElement } from '@hugeicons/react';
import {
    type ChannelIconEntry,
    projectFolderGlyph,
    projectIconGlyph,
    filterChannelIcons,
} from './channel-icon-catalog.ts';

const glyph = [] as unknown as IconSvgElement;

const entries: ChannelIconEntry[] = [
    { glyph, group: 'Tech', keywords: ['rocket'], label: 'Rocket', name: 'RocketIcon' },
    {
        glyph,
        group: 'Work',
        keywords: ['task', 'daily'],
        label: 'Task Daily',
        name: 'TaskDaily01Icon',
    },
    { glyph, group: 'Food', keywords: ['coffee', 'cup'], label: 'Coffee Cup', name: 'CoffeeIcon' },
];

test('a chosen icon is blank until it loads, and # stands only for none or a missing one', () => {
    const rocket = [] as unknown as IconSvgElement;
    const entry = { ...entries[0], glyph: rocket } as ChannelIconEntry;
    const loaded = { byName: new Map([[entry.name, entry]]), entries: [entry], groups: [] };
    expect(projectIconGlyph(null, 'RocketIcon', false)).toBeNull();
    expect(projectIconGlyph(loaded, 'RocketIcon', false)).toBe(rocket);
    expect(projectIconGlyph(null, null, false)).toBe(projectFolderGlyph);
    expect(projectIconGlyph(null, 'RocketIcon', true)).toBe(projectFolderGlyph);
    expect(projectIconGlyph(loaded, 'GoneIcon', false)).toBe(projectFolderGlyph);
});

describe('filterChannelIcons', () => {
    test('keeps every icon for an empty query', () => {
        expect(filterChannelIcons(entries, '   ')).toEqual(entries);
    });

    test('matches labels case-insensitively', () => {
        expect(filterChannelIcons(entries, 'ROCK').map((entry) => entry.name)).toEqual([
            'RocketIcon',
        ]);
    });

    test('matches keywords the label alone does not spell', () => {
        expect(filterChannelIcons(entries, 'cup').map((entry) => entry.name)).toEqual([
            'CoffeeIcon',
        ]);
    });

    test('requires every token to match', () => {
        expect(filterChannelIcons(entries, 'task daily').map((entry) => entry.name)).toEqual([
            'TaskDaily01Icon',
        ]);
        expect(filterChannelIcons(entries, 'task rocket')).toEqual([]);
    });
});
