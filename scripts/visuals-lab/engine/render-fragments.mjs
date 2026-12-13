import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkUniqueResultsDir, stampFor } from '../paths.mjs';
import { createVisualRenderer } from './render.mjs';
import { readSkillFragments } from './skill-fragments.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const minHeight = 60;
const width = Number(process.env.WIDTH ?? 736);

const stamp = stampFor();
const outDir = await mkUniqueResultsDir(path.join(here, '../results/fragments'), stamp);

const fragments = readSkillFragments().filter((fragment) => fragment.kind === 'visual');
const renderer = await createVisualRenderer({ width });
const results = [];

try {
    for (const fragment of fragments) {
        const { errors, files, heights } = await renderer.render({
            html: fragment.html,
            outDir,
            ready: fragment.html.includes('fetch(') ? 'network' : 'paint',
            slug: fragment.slug,
        });
        const short = Object.entries(heights)
            .filter(([, height]) => height < minHeight)
            .map(([scheme, height]) => `${scheme}: ${Math.round(height)}px tall`);
        results.push({ ...fragment, errors: [...errors, ...short], files, heights });
        const flag = errors.length + short.length > 0 ? '✗' : '·';
        process.stdout.write(
            `${flag} ${fragment.slug} — ${fragment.name} (${Object.values(heights)
                .map((height) => Math.round(height))
                .join('/')}px)\n`
        );
        for (const error of [...errors, ...short]) {
            process.stdout.write(`    ${error}\n`);
        }
    }
} finally {
    await renderer.close();
}

await writeFile(path.join(outDir, 'index.html'), contactSheet(results), 'utf8');
process.stdout.write(`\n${results.length} fragments → ${outDir}/index.html\n`);

const failed = results.filter((result) => result.errors.length > 0);
if (failed.length > 0) {
    process.stdout.write(
        `${failed.length} with findings: ${failed.map((r) => r.slug).join(', ')}\n`
    );
    process.exit(1);
}

function contactSheet(rendered) {
    const safe = (text) =>
        text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const body = [
        {
            rows: rendered,
            title: `${rendered.length} fragments`,
        },
    ]
        .map((group) => {
            const rows = group.rows
                .map(
                    (result) => `<figure${result.errors.length > 0 ? ' class="bad"' : ''}>
  <figcaption>${safe(result.name)}${
      result.errors.length > 0 ? ` — <b>${safe(result.errors.join('; '))}</b>` : ''
  }</figcaption>
  <div class="pair">
    <img alt="${safe(result.name)}, light" src="${result.files.light}">
    <img alt="${safe(result.name)}, dark" src="${result.files.dark}">
  </div>
</figure>`
                )
                .join('\n');
            return `<section><h2>${safe(group.title)}</h2>\n${rows}\n</section>`;
        })
        .join('\n');

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Visuals skill fragments — ${stamp}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 24px; background: #f6f6f5; color: #1b1a18;
    font: 14px/1.5 ui-sans-serif, system-ui, sans-serif; }
  h1 { font-size: 17px; font-weight: 600; margin: 0 0 4px; }
  h2 { font-size: 13px; font-weight: 600; margin: 32px 0 8px; color: #74716b;
    text-transform: uppercase; letter-spacing: 0.06em; }
  figure { margin: 0 0 16px; }
  figcaption { font-size: 13px; margin-bottom: 6px; }
  figure.bad figcaption { color: #a8402f; }
  .pair { display: flex; gap: 12px; align-items: flex-start; }
  .pair img { width: calc(50% - 6px); border-radius: 8px; border: 1px solid #e3e2df; }
  .pair img:last-child { background: #060607; }
  p.meta { color: #74716b; margin: 0 0 8px; }
</style></head>
<body>
<h1>Visuals skill fragments</h1>
<p class="meta">${rendered.length} fragments · ${width}px · light beside dark · ${stamp}</p>
${body}
</body></html>
`;
}
