import { expect, test } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { agentHtmlTokenNames } from '../../../apps/website/src/agent-html/tokens.ts';
import {
    extractFragment,
    fragmentFiles,
} from '../../../scripts/visuals-lab/engine/skill-fragments.mjs';
import { defaultVisualsSkill, visualsSkillFiles } from './managed-skills.ts';

const source = (slug: string) => visualsSkillFiles[`references/fragments/${slug}.md`] ?? '';
const fragments = fragmentFiles()
    .map((file: string) => extractFragment(visualsSkillFiles[`references/fragments/${file}`], file))
    .filter((fragment) => fragment !== null);
const visualFragments = fragments.filter((fragment) => fragment.kind === 'visual');

const chartFragments = visualFragments.filter((fragment) => fragment.html.includes('<!-- scale:'));
const plottedForms = [
    'area',
    'combo-bar-line',
    'diverging-bar',
    'donut',
    'emphasis-bar',
    'grouped-bar',
    'multi-line',
    'paired-panels',
    'ranked-horizontal-bar',
    'scatter-bubble',
    'stacked-bar',
    'trend-line',
];
const publishedTokens = new Set<string>([...agentHtmlTokenNames, '--chart-grid', '--chart-label']);

test('the skill ships a fragment file for every shape it teaches', () => {
    expect(fragments.length).toBe(fragmentFiles().length);
    expect(visualFragments.length).toBeGreaterThanOrEqual(25);
    expect(chartFragments.length).toBeGreaterThanOrEqual(10);
    for (const slug of plottedForms) {
        expect(
            chartFragments.some((fragment) => fragment.slug === slug),
            `${slug} is a plot and must carry its scale derivation`
        ).toBe(true);
    }
    for (const fragment of fragments) {
        const guidance = source(fragment.slug).split('```html')[0].trim();
        expect(guidance.split('\n').length, fragment.slug).toBeGreaterThan(2);
    }
});

test('no fragment hardcodes a color', () => {
    for (const fragment of fragments) {
        expect<string>(fragment.html, fragment.slug).not.toMatch(/#[0-9a-f]{3,8}\b/iu);
        expect<string>(fragment.html, fragment.slug).not.toMatch(/\brgba?\(\s*[\d.]/u);
        expect<string>(fragment.html, fragment.slug).not.toMatch(/\b(?:hsl|oklch|lab|lch)\(/u);
    }
});

test('no fragment names a token the frame does not publish', () => {
    for (const fragment of fragments) {
        for (const [name] of fragment.html.matchAll(/--[a-z][a-z0-9-]*/gu)) {
            expect(publishedTokens.has(name), `${fragment.slug}: ${name}`).toBe(true);
        }
    }
});

test('the only heading in a visual fragment is the hidden summary', () => {
    for (const fragment of visualFragments) {
        for (const [tag] of fragment.html.matchAll(/<h[1-6]\b[^>]*>/giu)) {
            expect<string>(tag, fragment.slug).toContain('clip-path:inset(50%)');
        }
    }
});

test('a bordered box in a visual fragment is a record card, never a plate', () => {
    for (const fragment of visualFragments) {
        for (const [tag] of fragment.html.matchAll(
            /<[a-z][a-z0-9]*\b[^>]*style="[^"]*"[^>]*>/giu
        )) {
            if (tag.includes('class="tip"')) {
                continue;
            }
            const style = /style="([^"]*)"/u.exec(tag)?.[1] ?? '';
            if (!style.includes('border:1px solid var(--border)')) {
                continue;
            }
            expect(style, fragment.slug).toContain('var(--surface)');
            expect(style, fragment.slug).toContain('var(--radius-card)');
        }
    }
});

test('every chart fragment opens with the summary and shows its scale', () => {
    for (const fragment of chartFragments) {
        expect<string>(fragment.html, fragment.slug).toContain(
            '<h2 style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">'
        );
        expect<string>(fragment.html, fragment.slug).toMatch(/<!-- scale:[^>]+-->/u);
    }
});

const noValueAxis = new Set(['donut', 'ranked-horizontal-bar']);
const isNiceStep = (step: number) => {
    const pow = 10 ** Math.floor(Math.log10(step));
    return [1, 2, 5, 10].some((multiple) => Math.abs(step - multiple * pow) < pow * 1e-9);
};

test('every value axis states a nice step and a max on a whole multiple of it', () => {
    let axes = 0;
    for (const fragment of chartFragments) {
        if (noValueAxis.has(fragment.slug)) {
            continue;
        }
        for (const [comment] of fragment.html.matchAll(/<!-- scale:[\s\S]*?-->/gu)) {
            const pairs = [
                ...comment.matchAll(/step (\d+(?:\.\d+)?) · max (\d+(?:\.\d+)?)( · mirrored)?/gu),
            ];
            expect(pairs.length, `${fragment.slug} names its step and max`).toBeGreaterThan(0);
            expect(
                comment.split('→ step = smallest of 1, 2, 5 × 10^k at or above ').length - 1,
                `${fragment.slug} spells out the tick rule for every axis`
            ).toBe(pairs.length);
            for (const [, stepText, maxText, mirrored] of pairs) {
                const label = `${fragment.slug}: step ${stepText} · max ${maxText}`;
                const step = Number(stepText);
                const intervals = (Number(maxText) / step) * (mirrored ? 2 : 1);
                const whole = Math.round(intervals);
                expect(isNiceStep(step), label).toBe(true);
                expect(Math.abs(intervals - whole), label).toBeLessThan(1e-9);
                expect(whole, label).toBeGreaterThanOrEqual(3);
                expect(whole, label).toBeLessThanOrEqual(5);
                axes += 1;
            }
        }
    }
    expect(axes).toBeGreaterThanOrEqual(12);
});

test('the niceStep recipe lands the worked cases on round axes', () => {
    const marks = visualsSkillFiles['references/marks-and-anatomy.md'] ?? '';
    const recipe = /const niceStep[\s\S]*?const ticks = [^\n]+/u.exec(marks)?.[0] ?? '';
    const axis = (values: number[]) => {
        const result: [number, number, number] = runInNewContext(
            `${recipe}
[step, max, ticks.length];`,
            { values }
        );
        return result;
    };
    const cases: [number, number, number][] = [
        [75, 20, 80],
        [282, 100, 300],
        [1342, 500, 1500],
        [8100, 2000, 10_000],
        [63, 20, 80],
        [4, 1, 4],
        [41, 10, 50],
    ];
    for (const [peak, step, max] of cases) {
        const [gotStep, gotMax, labels] = axis([peak]);
        expect([gotStep, gotMax], `peak ${peak}`).toEqual([step, max]);
        expect(labels, `peak ${peak}`).toBeGreaterThanOrEqual(4);
        expect(labels, `peak ${peak}`).toBeLessThanOrEqual(6);
    }
});

test('the skill ships no chart library', () => {
    const everyFile = { 'SKILL.md': defaultVisualsSkill, ...visualsSkillFiles };
    for (const [file, text] of Object.entries(everyFile)) {
        expect(text.toLowerCase(), file).not.toContain('chart.js');
        expect(text.toLowerCase(), file).not.toContain('chart.umd');
        expect(text, file).not.toContain('<canvas');
        expect(text, file).not.toContain('new Chart(');
    }
});
