import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    agentHtmlSandbox,
    buildVisualSrcDoc,
    visualHeights,
    visualSizeMessageType,
} from '../../../packages/haus-api/src/widgets/visual/frame.ts';
import { resolveTokens } from '../../agent-html-tokens/generate-ios-tokens.ts';
import { analyzeLayout, layoutFactsExpression, layoutFactsSchema } from './layout-probe.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const websiteRequire = createRequire(path.join(here, '../../../apps/website/package.json'));
const { chromium } = websiteRequire('@playwright/test');

const schemes = ['dark', 'light'];
const tokensCssByScheme = new Map(
    schemes.map((scheme) => [
        scheme,
        resolveTokens(scheme)
            .map((token) => `${token.name}: ${token.value};`)
            .join('\n'),
    ])
);

export { agentHtmlSandbox, visualHeights, visualSizeMessageType };

export const tokensCssFor = (scheme) => tokensCssByScheme.get(scheme) ?? '';

export const buildVisualDocument = ({ html, scheme }) =>
    buildVisualSrcDoc(html, tokensCssFor(scheme), scheme);

export const createVisualRenderer = async ({ width = 736 } = {}) => {
    const browser = await chromium.launch();
    const page = await browser.newPage({
        deviceScaleFactor: 2,
        viewport: { height: 1200, width: width + 160 },
    });

    const consoleErrors = [];
    page.on('console', (message) => {
        if (message.type() === 'error') {
            consoleErrors.push(message.text());
        }
    });
    page.on('pageerror', (error) => consoleErrors.push(String(error)));

    const load = async ({ html, ready, scheme }) => {
        consoleErrors.length = 0;
        await page.setContent(hostPage({ scheme, tokensCss: tokensCssFor(scheme), width }), {
            waitUntil: 'domcontentloaded',
        });
        await page.evaluate(
            (srcDoc) => window.hausRenderVisual(srcDoc),
            buildVisualDocument({ html, scheme })
        );
        await page
            .waitForFunction(() => window.hausVisualSized === true, null, { timeout: 15_000 })
            .catch(() => null);
        if (ready === 'network') {
            await page.waitForLoadState('networkidle').catch(() => null);
        }
        await page.waitForTimeout(500);
    };

    const probeLayout = async () => {
        const frame = page
            .frames()
            .find((candidate) => candidate.parentFrame() === page.mainFrame());
        if (!frame) {
            return ['the visual frame never loaded'];
        }
        const raw = await frame.evaluate(layoutFactsExpression).catch((error) => {
            consoleErrors.push(`layout probe failed: ${String(error)}`);
            return null;
        });
        let facts = null;
        try {
            facts = typeof raw === 'string' ? layoutFactsSchema.safeParse(JSON.parse(raw)) : null;
        } catch (error) {
            consoleErrors.push(`layout probe failed: ${String(error)}`);
        }
        return facts?.success ? analyzeLayout(facts.data).map((finding) => finding.message) : [];
    };

    return {
        close: () => browser.close(),
        probe: async ({ html, ready = 'paint' }) => {
            await load({ html, ready, scheme: 'dark' });
            const findings = await probeLayout();
            return { consoleErrors: [...new Set(consoleErrors)], findings };
        },
        render: async ({ html, outDir, ready = 'paint', slug }) => {
            const errors = [];
            const files = {};
            const heights = {};
            const unique = new Set();
            let findings = [];
            for (const scheme of schemes) {
                await load({ html, ready, scheme });
                const file = `${slug}-${scheme}.png`;
                await page.locator('#shell').screenshot({ path: path.join(outDir, file) });
                files[scheme] = file;
                heights[scheme] = await page.evaluate(
                    () => document.getElementById('frame').getBoundingClientRect().height
                );
                if (scheme === 'dark') {
                    findings = await probeLayout();
                }
                for (const text of consoleErrors) {
                    unique.add(text);
                }
                errors.push(...consoleErrors.map((text) => `${scheme}: ${text}`));
            }
            return { consoleErrors: [...unique], errors, files, findings, heights };
        },
    };
};

function hostPage({ scheme, tokensCss, width }) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
:root { color-scheme: ${scheme};
${tokensCss}
}
body { margin: 0; padding: 48px; background: var(--background); }
#shell { width: ${width}px; }
#frame { display: block; width: 100%; border: 0; background: transparent; }
</style></head><body>
<div id="shell"><iframe id="frame" sandbox="${agentHtmlSandbox}" style="height: ${visualHeights.fallback}px"></iframe></div>
<script>
window.hausVisualSized = false;
window.hausRenderVisual = function (srcDoc) {
    document.getElementById('frame').srcdoc = srcDoc;
};
addEventListener('message', function (event) {
    var frame = document.getElementById('frame');
    if (!frame || event.source !== frame.contentWindow) { return; }
    var data = event.data;
    if (!data || data.type !== '${visualSizeMessageType}' || typeof data.height !== 'number') { return; }
    var height = Math.min(${visualHeights.max}, Math.max(${visualHeights.min}, Math.round(data.height)));
    frame.style.height = height + 'px';
    window.hausVisualSized = true;
});
</script>
</body></html>`;
}
