import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ElectronApplication, expect } from '@playwright/test';
import { z } from 'zod';

const gallery = fileURLToPath(
    new URL(
        '../../../../experiments/haus-metal/.build/Haus Gallery.app/Contents/MacOS/Gallery',
        import.meta.url
    )
);
const pairs = [
    [
        'home',
        'Home composer',
        'Repository picker',
        'Hover No repo. Compare the icon insets, label baseline and gap to the chevron.',
    ],
    [
        'device',
        'Home composer',
        'Device picker',
        'Hover Development Mac. Check both sides of the laptop icon.',
    ],
    [
        'message',
        'AI chat',
        'Message click',
        'A click must leave selectable text without a field outline. Check the hover actions and the avatar.',
    ],
    [
        'context',
        'AI chat',
        'Secondary click',
        'Compare the six quick reactions, then Copy, Reply and View turn details.',
    ],
    [
        'reactions',
        'AI chat',
        'Add reaction',
        'Compare the anchored grid, order and spacing. Escape returns to the parent menu.',
    ],
    [
        'decision',
        'Decisions',
        'Decision in chat',
        'Check the question, evidence, recommended answer and custom reply.',
    ],
    [
        'answer',
        'Decisions',
        'Writing a reply',
        'Check the compact composer, empty send state and Cancel.',
    ],
    [
        'inbox',
        'Inbox',
        'Decision in Inbox',
        'Compare the Captain header, Open chat action and numbered choices.',
    ],
    [
        'tabs',
        'Workspace tabs',
        'Active workspace tab',
        'Check the embedded portrait, close target and adjacent plus.',
    ],
    ['task', 'Task chat', 'Task activity', 'Inspect the collapsed header and trailing chevron.'],
    [
        'expanded',
        'Task chat',
        'Expanded activity',
        'Compare the three steps, metadata and nested disclosures.',
    ],
    [
        'color',
        'Color picker',
        'Accent color',
        'Check the swatch anchor, spectrum, hue and hex field. Escape returns to the swatch.',
    ],
] as const;

interface Sample {
    ms: number;
    height: number;
}
interface Reference {
    metrics: Record<string, number>;
    opening: Sample[];
    closing: Sample[];
}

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
    const pages = z
        .array(z.string())
        .parse(JSON.parse(readFileSync(join(native, 'pages.json'), 'utf8')));
    const paired = new Set<string>(pairs.map(([, page]) => page));
    expect(pages).toEqual(expect.arrayContaining([...paired]));
    const coverage = { total: pages.length, missing: pages.filter((page) => !paired.has(page)) };
    const html = join(output, 'index.html');
    const files: string[] = [];
    const body = report(reference, metrics, files, coverage);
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

    for (const [component, tolerance] of Object.entries({
        tabs: 1,
        context: 1,
        reactions: 1,
        color: 1,
        message: 2,
        decision: 2,
        answer: 2,
        inbox: 2,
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
    for (const key of ['homeInset', 'deviceInset']) {
        expect(Math.abs(metrics[key] - reference.metrics[key])).toBeLessThanOrEqual(0.5);
    }
    const activityHeight = reference.metrics.expandedHeight - reference.metrics.taskHeight;
    expect(Math.abs(metrics.activityHeight - activityHeight)).toBeLessThanOrEqual(1);
    writeFileSync(html, body);
    console.log('Gallery review', html);
    return { reference, native: metrics, coverage };
}

function report(
    reference: Reference,
    metrics: Record<string, number>,
    files: string[],
    coverage: { total: number; missing: string[] }
) {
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
        <div><figure><figcaption>Haus · Electron</figcaption>${capture(key, title + ' in Haus')}</figure>
        <figure><figcaption>Gallery · ${page}</figcaption>${capture(key, title + ' in Gallery', true)}</figure></div></article>`
        )
        .join('');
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
    return `<!doctype html><html lang="en"><meta charset="utf-8">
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
    @media(max-width:780px){div{grid-template-columns:1fr}}
    </style><header><small>Haus Nova &nbsp; / &nbsp; Awaiting visual review</small>
    <h1>Gallery interaction review</h1>
    <p><strong>${pairs.length} dark states from ${coverage.total - coverage.missing.length} of ${coverage.total} pages.</strong> Select a crop to inspect its original. <a href="result.json">View the measurements</a>.</p>
    <p>Haus shows Orbit in #all. Gallery uses the same portrait for Blippy in #product, local fixtures and SF Symbols. Grouping changes the chat bubble corners. The Captain determines the Inbox tint.</p>
    <details><summary>${coverage.missing.length} pages without a paired capture</summary><p>${missing}</p></details>
    </header>${rows}
    <article><h2>Motion at 55 ms</h2>
    <p>These Gallery samples use the renderer clock. Compare the moving edge with the Electron height samples. Neither measures hardware frame pacing.</p>
    <div>${['opening', 'closing'].map((key) => `<figure><figcaption>${key === 'opening' ? 'Opening' : 'Closing'} · ${metrics[key + '55ms']} pt</figcaption>${capture(key, key, true)}</figure>`).join('')}</div>
    <p>Electron opening &nbsp; ${trace(reference.opening)}</p>
    <p>Electron closing &nbsp; ${trace(reference.closing)}</p>
    <div><figure><figcaption>Gallery · opening the first step</figcaption>${capture('nested-opening', 'The next two rows move down', true)}</figure>
    <figure><figcaption>Gallery · closing the first step</figcaption>${capture('nested-closing', 'The next two rows move up', true)}</figure></div>
    <div><figure><figcaption>Gallery · reduced motion</figcaption>${capture('paused', 'Before closing', true)}</figure>
    <figure><figcaption>Gallery · closed immediately</figcaption>${capture('reduced', 'After closing', true)}</figure></div></article></html>`;
}
