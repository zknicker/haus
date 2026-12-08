import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { HausGhost } from './haus-ghost.tsx';

describe('Haus ghost', () => {
    test('names the mark for assistive tech, but never when it is decorative', () => {
        const labelled = renderToStaticMarkup(<HausGhost />);
        const decorative = renderToStaticMarkup(<HausGhost aria-hidden="true" />);

        expect(labelled).toContain('<title>Haus</title>');
        expect(labelled).toContain('role="img"');
        expect(decorative).not.toContain('<title>');
        expect(decorative).not.toContain('role="img"');
    });

    test('drifts the mesh only for the animated iridescent fill, quicker when lively', () => {
        const classes = (markup: string) => markup.match(/class="(haus-ghost[^"]*)"/)?.[1];

        expect(classes(renderToStaticMarkup(<HausGhost animated fill="iridescent" />))).toBe(
            'haus-ghost haus-ghost--iridescent haus-ghost--animated'
        );
        expect(
            classes(renderToStaticMarkup(<HausGhost animated fill="iridescent" tempo="lively" />))
        ).toBe('haus-ghost haus-ghost--iridescent haus-ghost--animated haus-ghost--lively');
        expect(classes(renderToStaticMarkup(<HausGhost fill="iridescent" />))).toBe(
            'haus-ghost haus-ghost--iridescent'
        );
        expect(classes(renderToStaticMarkup(<HausGhost animated />))).toBe('haus-ghost');
    });
});
