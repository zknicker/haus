import { expect, test } from 'bun:test';
import {
    extractFragment,
    fragmentFiles,
} from '../../../scripts/visuals-lab/engine/skill-fragments.mjs';
import { visualsSkillFiles } from './managed-skills.ts';

const visualFragments = fragmentFiles()
    .map((file: string) => extractFragment(visualsSkillFiles[`references/fragments/${file}`], file))
    .filter((fragment) => fragment !== null)
    .filter((fragment) => fragment.kind === 'visual');
const chartFragments = visualFragments.filter((fragment) => fragment.html.includes('<!-- scale:'));

test('every chart svg states its takeaway and titles itself', () => {
    for (const fragment of chartFragments) {
        for (const [, open, body] of fragment.html.matchAll(/(<svg\b[^>]*>)([\s\S]*?)<\/svg>/giu)) {
            if (open.includes('aria-hidden="true"') || isBarViewport(open)) {
                continue;
            }
            expect<string>(open, fragment.slug).toContain('role="img"');
            expect<string>(open, fragment.slug).toMatch(/aria-label="[^"]{20,}"/u);
            expect<string>(body, `${fragment.slug} svg title`).toContain('<title>');
        }
    }
});

test('no full-width svg fixes a pixel height unless it stretches on purpose', () => {
    let checked = 0;
    for (const fragment of visualFragments) {
        for (const [open] of fragment.html.matchAll(/<svg\b[^>]*>/giu)) {
            if (!open.includes('width="100%"') || open.includes('preserveAspectRatio="none"')) {
                continue;
            }
            checked += 1;
            if (isFluidPlot(open)) {
                expect<string>(open, fragment.slug).toMatch(/\sheight="\d+"/u);
                continue;
            }
            expect<string>(open, fragment.slug).not.toMatch(/\sheight="/u);
        }
    }
    expect(checked).toBeGreaterThanOrEqual(chartFragments.length - 1);
});

test('every chart svg is drawn on the 736 column width or as a fluid plot', () => {
    let viewBoxPlots = 0;
    let fluidPlots = 0;
    for (const fragment of chartFragments) {
        for (const [open] of fragment.html.matchAll(/<svg\b[^>]*>/giu)) {
            if (open.includes('aria-hidden="true"') || isBarViewport(open)) {
                continue;
            }
            if (isFluidPlot(open)) {
                fluidPlots += 1;
                expect<string>(open, fragment.slug).toContain('min-width:0');
                expect<string>(fragment.html, `${fragment.slug} gutter`).toMatch(
                    /<svg width="\d+" height="\d+" aria-hidden="true"/u
                );
                continue;
            }
            viewBoxPlots += 1;
            expect<string>(open, fragment.slug).toContain('viewBox="0 0 736 ');
        }
    }
    expect(viewBoxPlots).toBeGreaterThanOrEqual(8);
    expect(fluidPlots).toBeGreaterThanOrEqual(3);
});

test('no svg text runs past the left or right edge of its drawing', () => {
    let checked = 0;
    for (const fragment of visualFragments) {
        for (const [, open, body] of fragment.html.matchAll(/(<svg\b[^>]*>)([\s\S]*?)<\/svg>/giu)) {
            const width = drawingWidth(open);
            if (width === null) {
                continue;
            }
            for (const [tag, label] of body.matchAll(/<text\b[^>]*>([^<]+)<\/text>/gu)) {
                const x = Number(/\sx="(-?[\d.]+)"/u.exec(tag)?.[1] ?? Number.NaN);
                if (Number.isNaN(x)) {
                    continue;
                }
                const size = Number(/font-size="([\d.]+)"/u.exec(tag)?.[1] ?? 12);
                const w = (labelWidth(label) * size) / 12;
                const anchor = /text-anchor="(start|middle|end)"/u.exec(tag)?.[1] ?? 'start';
                const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
                const where = `${fragment.slug}: "${label}" at x ${x} (${anchor})`;
                expect(left, where).toBeGreaterThanOrEqual(0);
                if (/^[-−+$\d.,%KM ]+$/u.test(label)) {
                    expect(left + w, where).toBeLessThanOrEqual(width);
                }
                checked += 1;
            }
        }
    }
    expect(checked).toBeGreaterThanOrEqual(100);
});

function isFluidPlot(open: string) {
    return open.includes('width="100%"') && !open.includes('viewBox=');
}

function isBarViewport(open: string) {
    return /^<svg\s+x="/u.test(open);
}

function drawingWidth(open: string) {
    const viewBox = /viewBox="0 0 ([\d.]+) /u.exec(open);
    if (viewBox) {
        return Number(viewBox[1]);
    }
    const fixed = /^<svg width="(\d+)"/u.exec(open);
    return fixed ? Number(fixed[1]) : null;
}

function labelWidth(label: string) {
    return [...label.trim()].reduce((w, c) => w + ('%M'.includes(c) ? 11.4 : 7.6), 0);
}
