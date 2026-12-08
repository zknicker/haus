import { afterEach, describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { selectColorTheme } from '../hooks/shell/use-color-theme.ts';
import { HausGhost } from './haus-ghost.tsx';
import { HausMascot } from './haus-mascot.tsx';
import { HausPumpkin } from './haus-pumpkin.tsx';
import { HausSantaGhost } from './haus-santa-ghost.tsx';

const render = () =>
    renderToStaticMarkup(<HausMascot animated aria-hidden="true" fill="iridescent" size={22} />);
const rootClasses = (markup: string) => markup.match(/class="(haus-ghost[^"]*)"/)?.[1];
const rootStyle = (markup: string) => markup.match(/style="([^"]+)"/)?.[1];

describe('Haus mascot', () => {
    afterEach(() => selectColorTheme('default', null));

    test('wears the costume of the selected theme and passes the call-site props through', () => {
        const worn = (theme: Parameters<typeof selectColorTheme>[0]) => {
            selectColorTheme(theme, null);
            const markup = render();
            return { classes: rootClasses(markup), titled: markup.includes('<title>') };
        };

        expect(worn('default')).toEqual({
            classes: 'haus-ghost haus-ghost--iridescent haus-ghost--animated',
            titled: false,
        });
        expect(worn('halloween').classes).toContain('haus-ghost--pumpkin');
        expect(worn('christmas-eve').classes).toContain('haus-ghost--santa');
        expect(worn('christmas-morning').classes).toContain('haus-ghost--santa');
        expect(worn('halloween').titled).toBe(false);
        expect(rootStyle(render())).toBe(rootStyle(renderToStaticMarkup(<HausGhost size={22} />)));
    });

    test("every costume takes the ghost's exact box, so it drops into every slot", () => {
        const ghost = rootStyle(renderToStaticMarkup(<HausGhost size={102} />));

        expect(ghost).toBe('height:102px;width:96px');
        expect(rootStyle(renderToStaticMarkup(<HausPumpkin size={102} />))).toBe(ghost);
        expect(rootStyle(renderToStaticMarkup(<HausSantaGhost size={102} />))).toBe(ghost);
    });

    test('scopes every def to the instance, so marks side by side never collide', () => {
        const markup = renderToStaticMarkup(
            <>
                <HausGhost fill="iridescent" />
                <HausPumpkin fill="iridescent" />
                <HausSantaGhost fill="iridescent" />
                <HausSantaGhost fill="iridescent" />
            </>
        );
        const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
        const references = [...markup.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);

        expect(new Set(ids).size).toBe(ids.length);
        expect(references.filter((id) => !ids.includes(id))).toEqual([]);
    });
});
