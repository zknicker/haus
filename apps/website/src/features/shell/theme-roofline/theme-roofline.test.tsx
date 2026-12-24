import { afterEach, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { selectColorTheme } from '../../../hooks/shell/use-color-theme.ts';
import { ThemeRoofline } from './theme-roofline.tsx';

afterEach(() => {
    selectColorTheme('default', null);
});

test('the roofline mounts nothing under a theme without it', () => {
    for (const theme of ['default', 'halloween'] as const) {
        selectColorTheme(theme, null);

        expect(renderToStaticMarkup(<ThemeRoofline />)).toBe('');
    }
});

test('the roofline mounts as hidden, inert art under both Christmas themes', () => {
    for (const theme of ['christmas-eve', 'christmas-morning'] as const) {
        selectColorTheme(theme, null);

        expect(renderToStaticMarkup(<ThemeRoofline />)).toBe(
            '<div aria-hidden="true" class="theme-roofline">' +
                '<canvas class="theme-roofline__flurries"></canvas>' +
                '<canvas class="theme-roofline__bulbs"></canvas>' +
                '<canvas class="theme-roofline__snow"></canvas></div>'
        );
    }
});
