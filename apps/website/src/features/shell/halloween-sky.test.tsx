import { afterEach, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { selectColorTheme } from '../../hooks/shell/use-color-theme.ts';
import { HalloweenSky } from './halloween-sky.tsx';

afterEach(() => {
    selectColorTheme('default', null);
});

test('the sky mounts nothing under the default theme', () => {
    selectColorTheme('default', null);

    expect(renderToStaticMarkup(<HalloweenSky />)).toBe('');
});

test('the sky mounts as hidden, inert art under Halloween', () => {
    selectColorTheme('halloween', null);

    expect(renderToStaticMarkup(<HalloweenSky />)).toBe(
        '<canvas aria-hidden="true" class="halloween-sky"></canvas>'
    );
});
