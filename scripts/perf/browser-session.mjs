import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDevPorts } from '../dev-ports.mjs';

export const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const perfOutputRoot = path.join(repositoryRoot, '.perf');

const websiteRequire = createRequire(path.join(repositoryRoot, 'apps/website/package.json'));
const { chromium } = websiteRequire('@playwright/test');

const serverPaths = /^\/(auth|trpc|api|healthz|wiki)(\/|$)/;
const contentTypes = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
    '.woff2': 'font/woff2',
};

export function parseArgs(list) {
    const options = {};
    for (let i = 0; i < list.length; i++) {
        const key = list[i].replace(/^--/, '');
        const next = list[i + 1];
        options[key] = next !== undefined && !next.startsWith('--') ? list[++i] : true;
    }
    return options;
}

export function defaultBase() {
    if (process.env.HAUS_PERF_BASE) {
        return process.env.HAUS_PERF_BASE;
    }
    const { websitePort } = resolveDevPorts({ repositoryRoot });
    return `http://localhost:${websitePort}`;
}

export function launchChrome({ headed = false } = {}) {
    return chromium.launch({
        args: ['--disable-features=LocalNetworkAccessChecks'],
        channel: 'chrome',
        headless: !headed,
    });
}

export function sidebarRow(name) {
    return `[data-slot="sidebar-menu-item"][aria-label="${name}"]`;
}

export async function captureAuth(browser, base) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${base}/`);
    await page.waitForSelector('[data-slot="sidebar-menu-item"]', { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const state = await context.storageState();
    await context.close();
    return state;
}

export async function serveDist(context, base, distDir) {
    const root = path.resolve(distDir);
    if (!existsSync(path.join(root, 'index.html'))) {
        throw new Error(`${root} has no index.html; run scripts/perf/build-prod-bundle.sh first`);
    }
    await context.route(`${base}/**`, (route) => {
        const url = new URL(route.request().url());
        if (
            url.pathname === '/auth/session' &&
            route.request().method() === 'GET' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        ) {
            return route.continue({ url: new URL('/auth/dev/session', url).toString() });
        }
        if (serverPaths.test(url.pathname)) {
            return route.fallback();
        }
        const requested = path.join(root, decodeURIComponent(url.pathname));
        const isFile =
            requested.startsWith(root) && existsSync(requested) && statSync(requested).isFile();
        const file = isFile ? requested : path.join(root, 'index.html');
        const ext = path.extname(file);
        return route.fulfill({
            body: readFileSync(file),
            headers: {
                'cache-control':
                    ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
                'content-type': contentTypes[ext] ?? 'application/octet-stream',
            },
            status: 200,
        });
    });
}

export async function throttleCpu(context, page, rate) {
    if (rate > 1) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    }
}
