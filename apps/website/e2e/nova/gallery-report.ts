import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ElectronApplication, expect } from '@playwright/test';
import { z } from 'zod';
import { measureButtonWidths } from './gallery-controls.ts';
import { measureCorners } from './gallery-corners.ts';
import { galleryArtifactFingerprint } from './gallery-fingerprint.ts';
import { isFixture, pairs } from './gallery-pairs.ts';
import type { ReviewMenuOptions } from './gallery-picker-review.ts';

const gallery = fileURLToPath(
    new URL(
        '../../../../experiments/haus-metal/.build/Haus Gallery.app/Contents/MacOS/Gallery',
        import.meta.url
    )
);
interface Sample {
    ms: number;
    height: number;
}
interface Reference {
    menus: Record<string, ReviewMenuOptions>;
    metrics: Record<string, number>;
    opening: Sample[];
    closing: Sample[];
}

const cornerSamples = [
    ['sidebarSearch', 'sidebar', 'Sidebar Search'],
    ['sidebarNew', 'sidebar', 'Sidebar +'],
    ['message', 'message', 'Message bubble'],
    ['decision', 'decision', 'Decision bubble'],
    ['decisionAction', 'decision', 'Decision answer button'],
    ['tabs', 'tabs', 'Active tab'],
    ['tabClose', 'tabs', 'Tab close button'],
    ['tabMark', 'tabs', 'Tab portrait'],
    ['inbox', 'inbox', 'Inbox card'],
    ['inboxBand', 'inbox', 'Inbox card header'],
    ['inboxAction', 'inbox', 'Inbox answer button'],
    ['reactions', 'reactions', 'Reaction picker panel'],
    ['color', 'color', 'Color picker panel'],
] as const;

type CornerContours = Awaited<ReturnType<typeof measureCorners>>;

export async function reviewGallery(
    output: string,
    reference: Reference,
    app: ElectronApplication
) {
    const native = join(output, 'native');
    execFileSync(gallery, ['--verify', '--review'], {
        env: { ...process.env, GALLERY_OUTPUT: native },
        timeout: 30_000,
        stdio: 'inherit',
    });
    const metrics = z
        .record(z.string(), z.number())
        .parse(JSON.parse(readFileSync(join(native, 'metrics.json'), 'utf8')));
    const menus = z
        .record(z.string(), z.object({ items: z.array(z.string()), selected: z.string() }))
        .parse(JSON.parse(readFileSync(join(native, 'menu-options.json'), 'utf8')));
    expect(menus, 'Gallery and Haus picker options and selected values').toEqual(reference.menus);
    const pages = z
        .array(z.string())
        .parse(JSON.parse(readFileSync(join(native, 'pages.json'), 'utf8')));
    const paired = new Set<string>(pairs.map(([, page]) => page));
    expect(pages).toEqual(expect.arrayContaining([...paired]));
    const coverage = { total: pages.length, missing: pages.filter((page) => !paired.has(page)) };
    const html = join(output, 'index.html');
    const { files, render } = report(reference, metrics, coverage);
    const invalid = await app.evaluate(
        ({ nativeImage }, paths) =>
            paths.filter((path) => {
                const image = nativeImage.createFromPath(path);
                if (image.isEmpty()) {
                    return true;
                }
                const pixels = image.toBitmap();
                return !pixels.some((value, index) => value !== pixels[index % 4]);
            }),
        files.map((name) => join(output, name))
    );
    expect(invalid, 'Missing, corrupt or blank Gallery evidence').toEqual([]);
    const primaryButton = await measureButtonWidths(app, output);
    writeFileSync(join(output, 'metrics.json'), JSON.stringify(reference.metrics, null, 2));
    const corners = await measureCorners(app, output, reference.metrics);
    for (const [name] of cornerSamples) {
        for (const property of ['CornerRadius', 'CornerExponent']) {
            const key = name + property;
            expect(metrics[key], key).toBeCloseTo(reference.metrics[key], 2);
        }
    }
    expect(metrics.pressWidth).toBe(metrics.hoverWidth);

    for (const [component, tolerance] of Object.entries({
        sidebarNew: 0.1,
        tabs: 1,
        context: 1,
        reactions: 1,
        color: 1,
        message: 2,
        decision: 2,
        answer: 2,
        inbox: 2,
        button: 1,
        disabled: 1,
        focus: 1,
        hover: 1,
        switch: 1,
        off: 1,
        code: 1,
        'device-hover': 1,
        'device-press': 1,
    })) {
        for (const dimension of ['Width', 'Height']) {
            const key = component + dimension;
            const difference = Math.abs(metrics[key] - reference.metrics[key]);
            expect(
                difference,
                key + ' • Gallery ' + metrics[key] + ' / Haus ' + reference.metrics[key]
            ).toBeLessThanOrEqual(tolerance);
        }
    }
    for (const key of ['homeInset', 'deviceInset', 'sidebarSearchHeight', 'sidebarGap']) {
        expect(Math.abs(metrics[key] - reference.metrics[key])).toBeLessThanOrEqual(0.5);
    }
    for (const dimension of ['Width', 'Height', 'Start', 'Gap']) {
        const key = 'home-menu' + dimension;
        expect(Math.abs(metrics[key] - reference.metrics[key]), key).toBeLessThanOrEqual(2);
    }
    for (const name of ['model', 'model-empty', 'reactions']) {
        for (const dimension of ['Width', 'Height', 'End', 'Gap']) {
            const key = name + dimension;
            expect(
                Math.abs(metrics[key] - reference.metrics[key]),
                key + ' ' + metrics[key] + ' / ' + reference.metrics[key]
            ).toBeLessThanOrEqual(1);
        }
        for (const sample of [reference.metrics, metrics]) {
            const below = sample[name + 'RoomBelow'];
            const needsFlip =
                below < sample[name + 'Height'] + 16 && sample[name + 'RoomAbove'] > below;
            const above = name !== 'reactions' || needsFlip;
            expect(sample[name + 'Above'], name + ' placement').toBe(Number(above));
        }
    }
    const activityHeight = reference.metrics.expandedHeight - reference.metrics.taskHeight;
    expect(Math.abs(metrics.activityHeight - activityHeight)).toBeLessThanOrEqual(1);
    writeFileSync(html, render(corners));
    console.log('Gallery review', html);
    return {
        artifactFingerprint: galleryArtifactFingerprint(output),
        primaryButton,
        corners,
        reference,
        native: metrics,
        menus,
        coverage,
        captures: pairs.map(([id, page]) => ({ id, page })),
    };
}

function report(
    reference: Reference,
    metrics: Record<string, number>,
    coverage: { total: number; missing: string[] }
) {
    const files: string[] = [];
    const capture = (name: string, alt: string, native = false) => {
        const path = (native ? 'native/' : '') + name + '.png';
        files.push(path);
        const source = native ? `srcset="${path} 2x"` : `src="${path}"`;
        return `<a href="${path}"><img alt="${alt}" ${source}></a>`;
    };
    const rows = pairs
        .map(
            ([key, page, title, detail]) =>
                `<article id="${key}"><h2>${title}</h2><p>${detail}${key === 'home' || key === 'device' ? ` The inset is ${reference.metrics[key + 'Inset']} px in Haus and ${metrics[key + 'Inset']} pt in Gallery.` : ''}</p>
        <div><figure><figcaption>${isFixture(key) ? 'HeroUI fixture · Haus theme' : 'Haus · Electron'}</figcaption>${capture(key, title + (isFixture(key) ? ' in the HeroUI fixture' : ' in Haus'))}</figure>
        <figure><figcaption>Gallery · ${page}</figcaption>${capture(key, title + ' in Gallery', true)}</figure></div></article>`
        )
        .join('');
    const deviceMenu = `<article><h2>Device menu · Electron reference</h2>
    <p>macOS presents the native menu outside the Gallery window. Compare the <a href="native/menu-options.json">native choices</a> and selected value. Menu position and tracking need live review.</p>
    ${capture('device-menu', 'Device menu in Haus')}</article>`;
    const trace = (samples: Sample[]) =>
        [0, 55, 110, 165, 220]
            .map((time) => {
                const nearest = samples.reduce((a, b) =>
                    Math.abs(a.ms - time) < Math.abs(b.ms - time) ? a : b
                );
                return `${nearest.ms} ms / ${Math.round(nearest.height)} px`;
            })
            .join(' · ');
    const missing = coverage.missing.join(' · ').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    const motion = `<article><h2>Motion at 55 ms</h2>
    <p>These Gallery samples use the renderer clock. Compare the moving edge with the Electron height samples. Neither measures hardware frame pacing.</p>
    <div>${['opening', 'closing'].map((key) => `<figure><figcaption>${key === 'opening' ? 'Opening' : 'Closing'} · ${metrics[key + '55ms']} pt</figcaption>${capture(key, key, true)}</figure>`).join('')}</div>
    <p>Electron opening &nbsp; ${trace(reference.opening)}</p>
    <p>Electron closing &nbsp; ${trace(reference.closing)}</p>
    <div><figure><figcaption>Gallery · opening the first step</figcaption>${capture('nested-opening', 'The next two rows move down', true)}</figure>
    <figure><figcaption>Gallery · closing the first step</figcaption>${capture('nested-closing', 'The next two rows move up', true)}</figure></div>
    <div><figure><figcaption>Gallery · reduced motion</figcaption>${capture('paused', 'Before closing', true)}</figure>
    <figure><figcaption>Gallery · closed immediately</figcaption>${capture('reduced', 'After closing', true)}</figure></div></article>`;
    const render = (
        corners: CornerContours
    ) => `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Haus · Gallery review</title><style>
    :root{color-scheme:dark;font:15px/1.55 -apple-system,system-ui,sans-serif;color:#fafafa;background:#0d0d0e}
    body{max-width:1480px;margin:auto;padding:32px 4vw}h1,h2,p,figure{margin:0}
    header,article{padding:24px 0;border-bottom:1px solid #303034}h1{line-height:1.25;letter-spacing:-1px;font-size:32px}
    h2{font-size:20px;font-weight:600}p{color:#bbbcc4;max-width:88ch;margin:6px 0}
    div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    figure{background:#060607;border-radius:12px;margin-top:12px;overflow:hidden}
    details{margin-top:16px}summary{cursor:pointer}figcaption,small{display:block}figcaption,small,summary,header a{color:#abd0ff;font-size:13px;font-weight:500}
    figcaption{background:#19191b;padding:9px 16px}figure a{display:block}img{display:block;margin:12px auto;max-width:100%}
    a:focus-visible{outline:2px solid #abd0ff;outline-offset:-2px}small{margin-bottom:10px}
    th,td{text-align:left;vertical-align:top;padding:2px 16px 2px 0}th[scope=row]{font-weight:400}table a{color:#abd0ff}
    @media(max-width:780px){div{grid-template-columns:1fr}}
    </style><header><small>Haus Nova &nbsp; / &nbsp; Awaiting visual review</small>
    <h1>Gallery interaction review</h1>
    <p><strong>${pairs.length} dark states from ${coverage.total - coverage.missing.length} of ${coverage.total} pages.</strong> Select a crop to inspect its original. <a href="result.json">View the measurements</a>.</p>
    <p>${pairs.filter(([id]) => isFixture(id)).length} reference crops use the installed HeroUI components with the Haus theme in an isolated page. The remaining crops come from the running Haus app.</p>
    <p>Haus shows Orbit in #all. Gallery uses the same portrait for Blippy in #product, local fixtures and SF Symbols. Grouping changes the chat bubble corners. The Captain determines the Inbox tint.</p>
    <details><summary>${coverage.missing.length} pages without a paired capture</summary><p>${missing}</p></details>
    </header>${cornerReport(reference.metrics, metrics, corners)}${rows}${deviceMenu}${motion}</html>`;
    return { files, render };
}

function cornerReport(
    electron: Reference['metrics'],
    galleryMetrics: Reference['metrics'],
    corners: CornerContours
) {
    const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
    const measured = (metrics: Reference['metrics'], name: string, unit: string) => {
        const shape = metrics[name + 'CornerExponent'] === 1 ? 'Round' : 'Squircle';
        return `${shape} · ${format.format(metrics[name + 'CornerRadius'])} ${unit}`;
    };
    const geometry = cornerSamples
        .map(
            ([name, capture, label]) =>
                `<tr><th scope="row"><a href="#${capture}">${label}</a></th><td>${measured(electron, name, 'px')}</td><td>${measured(galleryMetrics, name, 'pt')}</td></tr>`
        )
        .join('');
    const contours = [
        ['button', 'button', 'Primary button at rest'],
        ['hover', 'hover', 'Primary button on hover'],
        ['switch', 'off', 'Switch track off'],
    ]
        .map(([name, capture, label]) => {
            const sample = corners[name];
            return `<tr><th scope="row"><a href="#${capture}">${label}</a></th><td>${sample.shape} · ${format.format(sample.hausRadius)} px</td><td>Squircle · ≈${format.format(sample.galleryRadius)} pt</td></tr>`;
        })
        .join('');
    return `<article><h2>Corner measurements</h2>
    <p>Electron reports the computed top-right curve and effective radius. Gallery reports the Haus Kit drawing command. Round means a circular arc. Squircle means superellipse(1.5).</p>
    <table><thead><tr><th scope="col">Sample</th><th scope="col">Electron CSS</th><th scope="col">Gallery command</th></tr></thead><tbody>${geometry}</tbody></table>
    <h3>Rendered corner contours</h3>
    <p>For these HeroUI fixture and Gallery crops, the check probes the two right corners at three angles. Both contours match a squircle more closely than a circular arc. The Gallery radius is estimated from the pixels.</p>
    <table><thead><tr><th scope="col">Sample</th><th scope="col">HeroUI fixture CSS</th><th scope="col">Gallery pixel fit</th></tr></thead><tbody>${contours}</tbody></table></article>`;
}
