/**
 * The capability list for every frame that renders agent-authored HTML.
 *
 * What matters is what is ABSENT: without `allow-same-origin` the frame gets
 * an opaque origin, so the document cannot reach the app origin's cookies,
 * storage, or DOM. That omission is the entire boundary between "an agent
 * wrote some HTML" and "an agent can read your session". Never add it.
 *
 * One constant, imported by every surface, so the warning travels with the
 * value instead of sitting next to one of several copies.
 */
export const agentHtmlSandbox =
    'allow-forms allow-modals allow-pointer-lock allow-popups allow-scripts';

/**
 * The allowed external scripts, pinned by version. Charts are hand-drawn SVG
 * with no library (ADR 0033), so these two exist only for maps. Bumping a pin —
 * or adding one — is a deliberate supply-chain decision: update the skill
 * guidance and this CSP together (docs/internals/agent-html.md).
 */
export const visualD3Url = 'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js';
export const visualTopojsonClientUrl =
    'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js';

/**
 * The allowed `fetch` targets: map topology, pinned to the exact atlas file.
 * A choropleth needs real geometry, and these are the only two responses the
 * frame may read — `connect-src` is otherwise the exfiltration channel, so it
 * lists files, never an origin.
 */
export const visualUsAtlasStatesUrl = 'https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json';
export const visualWorldAtlasCountriesUrl =
    'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json';

export const visualCsp = [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${visualD3Url} ${visualTopojsonClientUrl}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    `connect-src ${visualUsAtlasStatesUrl} ${visualWorldAtlasCountriesUrl}`,
    "form-action 'none'",
    "base-uri 'none'",
].join('; ');

export const visualHeights = {
    fallback: 240,
    max: 100_000,
    min: 120,
} as const;

export type VisualColorScheme = 'dark' | 'light';

/** The `postMessage` type the size reporter sends to the host. */
export const visualSizeMessageType = 'haus-visual-size';

/**
 * Compose the sandbox document: CSP, the resolved theme token declarations, a
 * minimal base style, and a host-owned size reporter — then the model body.
 * Host plumbing lives in the head so the model content streams last and
 * partial bodies still parse (error-tolerant HTML parsing is the streaming
 * renderer).
 */
export function buildVisualSrcDoc(
    html: string,
    tokensCss: string,
    scheme: VisualColorScheme
): string {
    return [
        '<!doctype html><html><head><meta charset="utf-8">',
        `<meta http-equiv="Content-Security-Policy" content="${visualCsp}">`,
        '<style>',
        `:root { color-scheme: ${scheme}; ${tokensCss ? `\n${tokensCss}` : ''} }`,
        '* { box-sizing: border-box; }',
        'body { accent-color: var(--accent, currentColor); }',
        'body { margin: 0; padding: 8px 0; background: transparent; color: var(--foreground, inherit); font-family: var(--font-sans, system-ui, sans-serif); font-size: var(--app-ui-font-size, 14px); line-height: 1.5; -webkit-font-smoothing: antialiased; }',
        'table { width: 100%; border-collapse: collapse; caption-side: bottom; font-size: var(--app-ui-font-size, 14px); }',
        'th { padding: 8px 12px; text-align: left; vertical-align: middle; font-weight: 500; color: var(--foreground); line-height: 1.1; }',
        'td { padding: 8px 12px; vertical-align: middle; color: var(--muted-foreground); line-height: 1.2; }',
        'tr { border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); }',
        'tbody tr:hover { background: color-mix(in srgb, var(--foreground) 5%, transparent); }',
        'tfoot { font-weight: 500; } tfoot tr { border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent); border-bottom: none; }',
        'caption { position: sticky; left: 0; width: max-content; max-width: 100%; margin-top: 12px; color: var(--muted-foreground); text-align: left; }',
        'input, select, textarea { font: inherit; color: var(--foreground); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: var(--pad-sm) var(--pad-md); }',
        'button { font: inherit; font-weight: 500; color: var(--foreground); background: transparent; border: 1px solid var(--border); border-radius: var(--radius); padding: var(--pad-sm) var(--pad-md); cursor: pointer; }',
        'button:hover { background: var(--surface-secondary); }',
        'input[type="range"] { width: 100%; padding: 0; border: none; background: transparent; }',
        ':is(input, select, textarea, button):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }',
        '</style>',
        `<script>${sizeReporterScript}</script>`,
        '</head><body>',
        html,
        '</body></html>',
    ].join('\n');
}

/** Clamp a reported content height into the frame's allowed range. */
export function clampVisualHeight(value: number): number {
    return Math.min(visualHeights.max, Math.max(visualHeights.min, Math.round(value)));
}

const sizeReporterScript = `(function () {
    // The frame does not scroll, so a table wider than the body would
    // simply be cut off. Each table gets its own horizontal scroller before the
    // first size report; table layout itself is untouched, so a narrow table
    // still spans the full width.
    var wrapWideTables = function () {
        var tables = document.querySelectorAll('table');
        for (var i = 0; i < tables.length; i += 1) {
            var table = tables[i];
            var parent = table.parentNode;
            if (!parent || (parent.getAttribute
                && parent.getAttribute('data-haus-table-scroll') === 'true')) {
                continue;
            }
            var wrapper = document.createElement('div');
            wrapper.setAttribute('data-haus-table-scroll', 'true');
            wrapper.setAttribute(
                'style',
                'overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch;'
            );
            parent.insertBefore(wrapper, table);
            wrapper.appendChild(table);
        }
    };
    var report = function () {
        // Body offsetHeight fits content; documentElement.scrollHeight never
        // shrinks below the frame's own height, so it cannot shrink-to-fit.
        var body = document.body;
        var height = body ? body.offsetHeight : document.documentElement.scrollHeight;
        parent.postMessage({ height: Math.ceil(height), type: '${visualSizeMessageType}' }, '*');
    };
    addEventListener('DOMContentLoaded', function () {
        wrapWideTables();
        report();
        if (typeof ResizeObserver === 'function' && document.body) {
            new ResizeObserver(report).observe(document.body);
        }
    });
    addEventListener('load', report);
})();`;
