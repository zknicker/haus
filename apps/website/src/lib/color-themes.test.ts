import { describe, expect, test } from 'bun:test';
import { parseColorTheme } from './color-theme.ts';
import { colorThemeDefinition, colorThemes } from './color-themes.ts';

describe('color theme definitions', () => {
    test('every listed theme parses and resolves to its own definition', () => {
        for (const definition of colorThemes) {
            expect(parseColorTheme(definition.id)).toBe(definition.id);
            expect(colorThemeDefinition(definition.id)).toBe(definition);
        }
    });

    test('a custom theme derives its ladder from its palette and keeps the ghost and the own mode', () => {
        expect(colorThemeDefinition('custom-abc123')).toMatchObject({
            forcedMode: null,
            ground: 'palette',
            mascot: 'ghost',
        });
    });
});
