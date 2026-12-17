import { readFileSync } from 'node:fs';
import type { Inventory } from './generate';
import type { Export, Location, Primitive } from './source';

const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};
const css = readFileSync(new URL('./catalog.css', import.meta.url), 'utf8');
const coverageLabel = {
    missing: 'No example',
    partial: 'Partial example',
    example: 'Example',
};
type Pair = Inventory['gallery']['pages'][number]['pairs'][number];
type Crop = NonNullable<Inventory['gallery']['proof']>['captures'][number];

export function report(inventory: Inventory, repo: string) {
    const { packages, usage, gallery, product } = inventory;
    const entries = packages.flatMap((entry) => entry.exports);
    const inUse = new Set(product);
    const renderExport = exportRenderer(inventory, repo, entries);
    const count = (status: keyof typeof coverageLabel) =>
        gallery.interactions
            .filter((row) => row.status === status)
            .reduce((sum, row) => sum + row.components.length, 0);
    return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Haus · HeroUI interaction catalog</title><style>${css}</style>
<a class="skip" href="#catalog-results">Skip to results</a>
<header class="intro">
    <p class="brand">Haus <span>Design system</span></p>
    <h1>HeroUI interaction catalog</h1>
    <p class="subtle">${packages.map((entry) => `${escape(entry.name)} ${escape(entry.version)}`).join(' · ')}</p>
    <dl class="metrics">
        <div><dt>Haus components</dt><dd>${product.length}</dd></div>
        <div><dt>Gallery coverage</dt><dd>${count('missing')} <small>missing</small> · ${count('partial')} <small>partial</small> · ${count('example')} <small>example</small></dd></div>
        <div><dt>Paired captures</dt><dd>${gallery.proof?.captures.length ?? 0}</dd></div>
    </dl>
    <p class="subtle copy">Each check runs a group of local interactions. A passing group covers its recorded steps. Compare the paired crops for visual differences and run product journeys to establish parity.</p>
    ${gallery.proof ? `<p class="run"><a href="${escape(gallery.proof.report)}">Open paired review</a> <a href="${escape(gallery.proof.result)}">Run result</a> <time datetime="${escape(gallery.proof.capturedAt)}">${escape(gallery.proof.capturedAt.replace('T', ' ').slice(0, 16))} UTC</time></p>` : '<p class="subtle">No current paired run linked.</p>'}
</header>
<div class="toolbar">
    <nav aria-label="Catalog">
        <a href="#interactions">Interactions</a><a href="#remaining">Remaining</a><a href="#product">Product source</a><a href="#library">Library</a><a href="#gallery">Gallery</a><a href="catalog.json">JSON</a>
    </nav>
    <form role="search" class="filters">
        <label>Search <input id="find" type="search" autocomplete="off" placeholder="Component, behavior, or file"></label>
        <label data-interaction-filter>Coverage <select id="coverage"><option value="all">All</option><option value="attention">Needs attention</option><option value="missing">No example</option><option value="partial">Partial</option><option value="example">Example</option></select></label>
        <label data-interaction-filter>Evidence <select id="evidence"><option value="all">All</option><option value="paired">Paired</option><option value="product">Haus screen</option><option value="fixture">Fixture</option></select></label>
    </form>
</div>
<main id="catalog-results">
<p id="filter-result" class="subtle" aria-live="polite"></p>
${usage.unresolved.length ? `<h2>Unresolved sites</h2><ul>${usage.unresolved.map((item) => `<li>${escape(item.specifier)} · ${sourceLink(repo, item.location)}</li>`).join('')}</ul>` : ''}
<section id="interactions" data-section="interactions" data-label="interactions">
    <span id="remaining"></span><h2>Product interactions</h2>
    ${interactionIndex(inventory, repo)}
</section>
<section id="product" data-section="product" data-label="product exports">
    <h2>Product source</h2><p class="subtle">Static usage in ${usage.sourceFileCount} website source files. Test and type-only imports stay outside product scope.</p>
    ${entries
        .filter((entry) => inUse.has(entry.id))
        .map(renderExport)
        .join('')}
</section>
<section id="library" data-section="library" data-label="library exports">
    <h2>Library inventory</h2><p class="subtle">Unused components, utilities, and external exports from the installed packages.</p>
    ${entries
        .filter((entry) => !inUse.has(entry.id))
        .map(renderExport)
        .join('')}
</section>
<section id="gallery" data-section="gallery" data-label="Gallery stories">
    <h2>Gallery stories</h2>
    ${gallery.pages.map((page) => `<details class="record" data-search="${escape(page.title + ' ' + page.pairs.map((pair) => pair.interaction).join(' '))}"><summary>${escape(page.title)} <small>${page.pairs.length} configured comparisons</small></summary><div class="record-body">${sourceLink(repo, page.location, 'Story source')}${page.pairs.length ? `<ul>${page.pairs.map((pair) => `<li>${sourceLink(repo, pair.location, pair.interaction)} · ${pairSource(pair)}</li>`).join('')}</ul>` : ''}</div></details>`).join('')}
</section>
</main>${filterScript}
</html>\n`;
}

function interactionIndex({ gallery }: Inventory, repo: string) {
    const titles = new Map(gallery.pages.map((page) => [page.title, page]));
    const captures = new Map(gallery.proof?.captures.map((capture) => [capture.id, capture]));
    return gallery.interactions
        .map((row) => {
            const story = row.page ? titles.get(row.page) : undefined;
            const matched = row.captures.flatMap((id) => {
                const pair = story?.pairs.find((entry) => entry.key === id);
                const capture = captures.get(id);
                return pair && capture && capture.page === row.page ? [{ pair, capture }] : [];
            });
            const evidence = matched.map(({ pair, capture }) => pairedCrop(pair, capture)).join('');
            const types = Array.from(
                new Set(matched.map(({ pair }) => (pair.isFixture ? 'fixture' : 'product')))
            ).join(' ');
            const components = row.components
                .map((id) => `<a href="#${encodeURIComponent(id)}">${componentName(id)}</a>`)
                .join(' ');
            const search = [
                row.components.join(' '),
                row.page,
                row.interaction,
                row.remaining,
                ...matched.map(({ pair }) => pair.interaction),
            ].join(' ');
            const id = `interaction-${row.components[0]?.split('#').at(-1)}-${row.components[0]?.startsWith('@heroui-pro/') ? 'pro' : 'oss'}`;
            return `<article id="${escape(id)}" class="interaction" data-search="${escape(search)}" data-coverage="${row.status}" data-evidence="${types}">
            <div class="key"><h3>${components}</h3><span class="coverage">${coverageLabel[row.status]}</span></div>
            <div class="interaction-body">
                ${story ? `<p class="story">${sourceLink(repo, story.location, story.title)}</p>` : ''}
                <p>${escape(row.interaction)}</p>
                ${row.remaining ? `<p class="remaining"><strong>Remaining</strong> ${escape(row.remaining)}</p>` : ''}
                ${behaviorCheck(row.check)}
                ${evidence ? `<details class="evidence"><summary>Paired crops <small>${matched.length}</small></summary>${evidence}</details>` : ''}
            </div>
            <a class="anchor" href="#${escape(id)}" aria-label="Link to ${escape(row.components[0] ?? 'interaction')}">#</a>
        </article>`;
        })
        .join('');
}

function behaviorCheck(check: Inventory['gallery']['interactions'][number]['check']) {
    const label = check ? (check.verified ? 'Group passed' : 'Group pending') : 'No focused check';
    const command = check ? ` <code>./gallery.sh verify ${escape(check.group)}</code>` : '';
    const link =
        check?.verified && check.evidence
            ? ` <a href="${escape(check.evidence)}">Check evidence</a>`
            : '';
    return `<p class="local-check">Native checks <strong>${label}</strong>${command}${link}</p>`;
}

function pairedCrop(pair: Pair, capture: Crop) {
    const base = capture.href.slice(0, capture.href.lastIndexOf('/') + 1);
    const image = (folder: string, label: string) => {
        const href = escape(`${base}${folder}${encodeURIComponent(capture.id)}.png`);
        return `<figure><a href="${href}"><img loading="lazy" decoding="async" src="${href}"${folder ? ` srcset="${href} 2x"` : ''} alt="${escape(pair.interaction + ' · ' + label)}"></a><figcaption>${label}</figcaption></figure>`;
    };
    return `<div class="pair"><h4><a href="${escape(capture.href)}">${escape(pair.interaction)}</a></h4>
        <div class="crops">${image('', pairSource(pair))}${image('native/', 'Haus Gallery')}</div></div>`;
}

function pairSource(pair: Pair) {
    return pair.isFixture ? 'HeroUI fixture · Electron' : 'Haus · Electron';
}

function exportRenderer({ usage }: Inventory, repo: string, entries: Export[]) {
    const imports = groupById(usage.imports);
    const uses = groupById(usage.uses);
    const names = new Map(entries.map((entry) => [entry.id, entry.name]));
    const site = (id: string) => (uses.get(id) ?? []).filter((use) => !use.test);
    return (entry: Export) => {
        const observed = site(entry.id);
        const rawImports = imports.get(entry.id) ?? [];
        const dotNames = new Set(entry.parts.map((part) => part.name));
        const primary = observed.filter((use) => !use.part || !dotNames.has(use.part));
        const search = [
            entry.id,
            entry.kind,
            entry.source.file,
            entry.parts.map((part) => part.name).join(' '),
            ...new Set(observed.map((use) => use.location.file)),
        ].join(' ');
        const parts = entry.parts.map((part) => {
            const use = [
                ...observed.filter((item) => item.part === part.name),
                ...part.aliases.flatMap((alias) => site(alias).filter((item) => !item.part)),
            ];
            return `<details><summary>${escape(part.name)} <small>${counts(use)}</small></summary>
                <p>${sourceLink(repo, part.source, 'Compound attachment')}${part.aliases.length ? ` · ${escape(part.aliases.map((id) => names.get(id) ?? id).join(', '))}` : ''}</p>
                ${primitiveLinks(repo, part.primitives)}${observations(repo, use)}</details>`;
        });
        return `<details class="record" id="${escape(entry.id)}" data-search="${escape(search)}">
            <summary>${componentName(entry.id)} <small>${entry.kind} · ${counts(observed)}</small></summary>
            <div class="record-body"><p>${sourceLink(repo, entry.source, 'Distributed source')}${entry.importedFrom ? ` · ${escape(entry.importedFrom)}` : ''} · ${escape(entry.entrypoints.join(', '))}</p>
            ${primitiveLinks(repo, entry.primitives)}
            ${rawImports.length ? `<details><summary>${rawImports.length} named imports</summary><ul>${rawImports.map((item) => `<li>${escape(item.local)} · ${escape(item.module)} · ${sourceLink(repo, item.location)}${item.test ? ' · test' : ''}</li>`).join('')}</ul></details>` : ''}
            ${observations(repo, primary)}${parts.join('')}</div>
        </details>`;
    };
}

const filterScript = `<script>
const panels = Array.from(document.querySelectorAll('[data-section]'));
const controls = document.querySelector('.filters');
const find = document.querySelector('#find');
const coverage = document.querySelector('#coverage');
const evidence = document.querySelector('#evidence');
const result = document.querySelector('#filter-result');
const nav = Array.from(document.querySelectorAll('nav a[href^="#"]'));
let panel = panels[0];
function filter() {
    const words = find.value.toLowerCase().trim().split(/\\s+/).filter(Boolean);
    let shown = 0;
    const rows = Array.from(panel.querySelectorAll('[data-search]'));
    for (const row of rows) {
        const matches = words.every(word => row.dataset.search.toLowerCase().includes(word));
        const within = panel.id !== 'interactions' || (
            (coverage.value === 'all' || coverage.value === row.dataset.coverage
                || (coverage.value === 'attention' && row.dataset.coverage !== 'example'))
            && (evidence.value === 'all' || (evidence.value === 'paired' ? row.dataset.evidence : row.dataset.evidence.split(' ').includes(evidence.value)))
        );
        row.hidden = !(matches && within);
        shown += Number(!row.hidden);
    }
    result.textContent = shown + ' of ' + rows.length + ' ' + panel.dataset.label;
}
function route() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { id = ''; }
    const anchor = document.getElementById(id);
    panel = anchor?.closest('[data-section]') ?? (id === 'catalog-results' ? panel : panels[0]);
    const remaining = id === 'remaining';
    for (const item of panels) item.hidden = item !== panel;
    for (const label of controls.querySelectorAll('[data-interaction-filter]')) label.hidden = panel.id !== 'interactions';
    for (const link of nav) {
        if (link.hash === '#' + (remaining ? 'remaining' : panel.id)) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    if (id === 'catalog-results') { filter(); return; }
    coverage.value = remaining ? 'attention' : 'all';
    evidence.value = 'all';
    if (anchor?.hasAttribute('data-search')) {
        find.value = '';
        if (anchor.tagName === 'DETAILS') anchor.open = true;
        requestAnimationFrame(() => anchor.scrollIntoView({ block: 'start' }));
    } else if (anchor) {
        requestAnimationFrame(() => panel.scrollIntoView({ block: 'start' }));
    }
    filter();
}
controls.addEventListener('submit', event => event.preventDefault());
controls.addEventListener('input', filter);
window.addEventListener('hashchange', route);
for (const link of nav) link.addEventListener('click', () => { if (link.hash === location.hash) route(); });
route();
</script>`;

function groupById<T extends { id: string }>(entries: T[]) {
    const groups = new Map<string, T[]>();
    for (const entry of entries) {
        const group = groups.get(entry.id);
        if (group) {
            group.push(entry);
        } else {
            groups.set(entry.id, [entry]);
        }
    }
    return groups;
}

function componentName(id: string) {
    const [pkg, bare] = id.split('#');
    return (
        escape(bare ?? id) +
        (pkg?.startsWith('@heroui-pro/') ? ' <span class="pro">Pro</span>' : '')
    );
}

function counts(uses: Inventory['usage']['uses']) {
    const jsx = uses.filter((use) => use.kind === 'jsx').length;
    return uses.length
        ? `${jsx} JSX · ${uses.length - jsx} references · ${new Set(uses.map((use) => use.location.file)).size} files`
        : '0 product uses';
}

function observations(repo: string, uses: Inventory['usage']['uses']) {
    return uses.length
        ? `<details><summary>${counts(uses)}</summary><ul>${uses.map((use) => `<li>${sourceLink(repo, use.location)}${use.part ? ` · ${escape(use.part)}` : ''}${use.props?.length ? ` · <code>${escape(use.props.join(', '))}</code>` : ''}</li>`).join('')}</ul></details>`
        : '';
}

function primitiveLinks(repo: string, primitives: Primitive[]) {
    return primitives.length
        ? `<p>React Aria · ${primitives.map((item) => sourceLink(repo, item.location, `${item.module}#${item.symbol}`)).join(' · ')}</p>`
        : '';
}

function sourceLink(
    repo: string,
    { file, line, column }: Location,
    name = `${file}:${line}:${column}`
) {
    const path = [repo, ...file.split('/').map(encodeURIComponent)].join('/');
    return `<a href="${escape(path)}#L${line}">${escape(name)}</a>`;
}

function escape(value: string) {
    return value.replaceAll(/[&<>"']/gu, (character) => entities[character] ?? character);
}
