import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { VIEWBOX_HEIGHT, VIEWBOX_WIDTH } from './haus-ghost-paths.ts';
import { HausGhost } from './haus-ghost.tsx';

const iridescent = () => renderToStaticMarkup(<HausGhost fill="iridescent" />);
const ghostCss = await Bun.file(new URL('./haus-ghost.css', import.meta.url)).text();
const MESH_IDS = ['azure', 'violet', 'rose'] as const;

describe('Haus ghost motion', () => {
    test('drifts the mesh only for the animated iridescent fill', () => {
        expect(renderToStaticMarkup(<HausGhost animated fill="iridescent" />)).toContain(
            'haus-ghost--animated'
        );
        expect(iridescent()).not.toContain('haus-ghost--animated');
        expect(renderToStaticMarkup(<HausGhost animated />)).not.toContain('haus-ghost--animated');
    });

    test('steps every loop onto one shared grid, so the mark repaints once for all three', () => {
        const ticks = MESH_IDS.map((id) => {
            const rule = ghostCss.slice(
                ghostCss.indexOf(`.haus-ghost--animated .haus-ghost__blob--${id} {`)
            );
            const period = Number(rule.match(/animation-duration:\s*calc\(([\d.]+)s/)?.[1]);
            const steps = Number(
                rule.match(/animation-timing-function:\s*steps\((\d+),\s*end\)/)?.[1]
            );
            const segments = keyframeStops(id).length - 1;

            expect(period).toBeGreaterThan(0);
            expect(steps).toBeGreaterThan(0);
            return period / (segments * steps);
        });

        expect(ticks).toEqual([ticks[0], ticks[0], ticks[0]]);
        expect(ticks[0]).toBeLessThanOrEqual(0.5);
        expect(ghostCss).not.toContain('ease-in-out');
    });

    test('stops the drift when the window is not being looked at', () => {
        expect(ghostCss).toContain('html.window-blurred .haus-ghost--animated .haus-ghost__blob');
        expect(ghostCss.slice(ghostCss.indexOf('html.window-blurred'))).toContain(
            'animation-play-state: paused'
        );
        expect(ghostCss.slice(ghostCss.indexOf('@media (prefers-reduced-motion'))).toContain(
            'animation-play-state: paused'
        );
    });

    test('sweeps each blob far enough to see, and never out of its own quadrant', () => {
        const markup = iridescent();
        const blobs = Object.fromEntries(
            [...markup.matchAll(/haus-ghost__blob--(\w+)"[^>]*cx="([\d.]+)" cy="([\d.]+)"/g)].map(
                ([, id, cx, cy]) => [id, { cx: Number(cx), cy: Number(cy) }]
            )
        );
        const reach = (id: string) => {
            const stops = keyframeStops(id);
            const xs = stops.map((stop) => blobs[id].cx + stop.x);
            const ys = stops.map((stop) => blobs[id].cy + stop.y);
            return {
                width: Math.max(...xs) - Math.min(...xs),
                height: Math.max(...ys) - Math.min(...ys),
                left: Math.min(...xs),
                top: Math.min(...ys),
                bottom: Math.max(...ys),
            };
        };

        for (const id of MESH_IDS) {
            const loop = reach(id);
            expect(Math.max(loop.width, loop.height)).toBeGreaterThan(VIEWBOX_WIDTH * 0.4);
        }
        expect(reach('azure').left).toBeGreaterThan(VIEWBOX_WIDTH / 2);
        expect(reach('azure').bottom).toBeLessThan(VIEWBOX_HEIGHT * 0.6);
        expect(reach('rose').left).toBeGreaterThan(VIEWBOX_WIDTH / 2);
        expect(reach('rose').top).toBeGreaterThan(VIEWBOX_HEIGHT * 0.6);
    });

    test('leaves the colored rim and its halo standing still', () => {
        const rim = ghostCss.slice(ghostCss.indexOf('.haus-ghost__rim-color'));

        expect(iridescent()).not.toContain('<animate');
        expect(rim.slice(0, rim.indexOf('}'))).not.toContain('animation');
        expect(ghostCss).not.toContain('haus-ghost__rim-stop');
        expect(ghostCss).not.toContain('fill-opacity: var(--haus-ghost-blob-peak)');
    });

    test('quickens the drift only when a lively tempo is asked for', () => {
        expect(
            renderToStaticMarkup(<HausGhost animated fill="iridescent" tempo="lively" />)
        ).toContain('haus-ghost--lively');
        expect(renderToStaticMarkup(<HausGhost animated fill="iridescent" />)).not.toContain(
            'haus-ghost--lively'
        );
    });
});

function keyframeStops(id: string) {
    const block = ghostCss.slice(ghostCss.indexOf(`@keyframes haus-ghost-drift-${id} {`));

    return [
        ...block
            .slice(0, block.indexOf('\n}'))
            .matchAll(/translate\((-?[\d.]+)p?x?,\s*(-?[\d.]+)p?x?\)/g),
    ].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
}
