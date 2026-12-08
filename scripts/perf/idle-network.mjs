#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
    captureAuth,
    defaultBase,
    launchChrome,
    parseArgs,
    repositoryRoot,
    serveDist,
    sidebarRow,
} from './browser-session.mjs';
import { socketRecorder, watchNetwork } from './idle-network-capture.mjs';

const args = parseArgs(process.argv.slice(2));
const scenario = typeof args.scenario === 'string' ? args.scenario : 'channel';
const seconds = Number(args.seconds ?? 180);
const channel = typeof args.channel === 'string' ? args.channel : 'product';
const base = typeof args.base === 'string' ? args.base : defaultBase();
const distDir = typeof args['serve-dist'] === 'string' ? path.resolve(args['serve-dist']) : null;
const scenarios = ['channel', 'inbox', 'profile', 'hide-show', 'ws-drop', 'offline-online'];
if (!scenarios.includes(scenario)) {
    throw new Error(`unknown --scenario ${scenario}; one of ${scenarios.join(', ')}`);
}

const events = [];
let windowStart = null;
const now = () => Date.now();
const record = (kind, detail = {}) => {
    if (windowStart !== null) {
        events.push({ at: now() - windowStart, kind, ...detail });
    }
};

const session = args.electron === true ? await openElectron() : await openChrome();
const { page } = session;
await page.addInitScript(socketRecorder);
watchNetwork(page, { base, record });

await page.goto(`${base}/`);
await page.waitForSelector('[data-slot="sidebar-menu-item"]', { timeout: 60_000 });
await openScenarioView(page);
await page.waitForTimeout(15_000);

windowStart = now();
console.error(`[idle] ${scenario} for ${seconds}s on ${page.url()}`);
await runScenario(page);
const measuredSeconds = (now() - windowStart) / 1000;
windowStart = null;
await session.close();

report(measuredSeconds);

async function openChrome() {
    const browser = await launchChrome({ headed: args.headed === true });
    browser.on('disconnected', () => abandon('Chrome exited mid-run'));
    const storageState = distDir ? await captureAuth(browser, base) : undefined;
    const context = await browser.newContext({
        storageState,
        viewport: { height: 900, width: 1440 },
    });
    if (distDir) {
        await serveDist(context, base, distDir);
    }
    const page = await context.newPage();
    return {
        close: () => browser.close(),
        page,
        setOffline: (offline) => context.setOffline(offline),
    };
}

async function openElectron() {
    const websiteRoot = path.join(repositoryRoot, 'apps/website');
    const websiteRequire = createRequire(path.join(websiteRoot, 'package.json'));
    const { _electron } = websiteRequire('@playwright/test');
    // WARNING: Electron must not inherit the dev-port vars, or its quit cleanup stops the stack's Vite.
    const { HAUS_WEBSITE_PORT: _websitePort, ...inherited } = process.env;
    const env = {
        ...inherited,
        HAUS_DEV_STACK_ID: `idle-network-${now()}`,
        HAUS_ELECTRON_DEV_URL: base,
    };
    const app = await _electron.launch({
        args: ['electron/main.cjs'],
        cwd: websiteRoot,
        env,
        executablePath: websiteRequire('electron'),
    });
    app.on('close', () => abandon('Electron exited mid-run'));
    const page = await app.firstWindow();
    return {
        close: () => app.close(),
        page,
        setOffline: (offline) => page.context().setOffline(offline),
    };
}

async function openScenarioView(target) {
    if (scenario === 'inbox') {
        const url = new URL(target.url());
        const route = url.hash.startsWith('#/') ? url.hash.slice(1) : url.pathname;
        const inbox = route.replace(/^(\/s\/[^/]+).*$/u, '$1/inbox');
        await target.evaluate(
            ([href, useHash]) => {
                if (useHash) {
                    location.hash = href;
                    return;
                }
                history.pushState(null, '', href);
                dispatchEvent(new PopStateEvent('popstate'));
            },
            [inbox, url.hash.startsWith('#/')]
        );
        await target.waitForTimeout(2000);
        return;
    }
    await target.click(sidebarRow(channel));
    await target.waitForTimeout(2000);
    if (scenario === 'profile') {
        await target
            .getByRole('button', { name: /^Open .+'s profile$/ })
            .first()
            .click();
        await target.waitForURL(/\/agents\//, { timeout: 15_000 });
    }
}

async function runScenario(target) {
    const half = (seconds * 1000) / 2;
    if (scenario === 'hide-show') {
        await setVisibility(target, 'hidden');
        record('hidden');
        await target.waitForTimeout(half);
        await setVisibility(target, 'visible');
        record('visible');
        await target.waitForTimeout(half);
        return;
    }
    if (scenario === 'ws-drop') {
        await target.waitForTimeout(half);
        record('drop', { sockets: await target.evaluate(() => window.__idleDropSockets()) });
        await target.waitForTimeout(half);
        return;
    }
    if (scenario === 'offline-online') {
        await target.waitForTimeout(half);
        record('offline');
        await session.setOffline(true);
        await target.waitForTimeout(5000);
        await session.setOffline(false);
        record('online');
        await target.waitForTimeout(half - 5000);
        return;
    }
    await target.waitForTimeout(seconds * 1000);
}

function abandon(reason) {
    if (windowStart !== null) {
        console.error(`[idle] ${reason}; discard this run`);
        process.exit(2);
    }
}

function setVisibility(target, state) {
    return target.evaluate((next) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: next });
        Object.defineProperty(document, 'hidden', {
            configurable: true,
            value: next === 'hidden',
        });
        document.dispatchEvent(new Event('visibilitychange'));
    }, state);
}

function report(measured) {
    const minutes = measured / 60;
    const counts = new Map();
    for (const event of events) {
        const key = `${event.kind} ${event.procedure ?? ''}`.trim();
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const http = events.filter((event) => event.kind === 'trpc').length;
    const batches = events.filter((event) => event.kind === 'http-batch').length;
    const rows = [...counts]
        .sort((a, b) => b[1] - a[1])
        .map(
            ([key, count]) =>
                `${(count / minutes).toFixed(2).padStart(7)}/min ${String(count).padStart(4)}  ${key}`
        );
    const target = args.electron === true ? 'electron' : distDir ? 'prod' : 'dev';
    console.log(`scenario ${scenario} (${target}), ${measured.toFixed(0)}s measured`);
    console.log(
        `HTTP tRPC: ${batches} requests (${(batches / minutes).toFixed(2)}/min), ${http} procedures (${(http / minutes).toFixed(2)}/min)`
    );
    console.log(rows.join('\n') || '  (no traffic)');
    const marks = events.filter(
        (event) => !['fetch', 'http-batch', 'trpc', 'ws-call'].includes(event.kind)
    );
    for (const mark of marks) {
        console.log(`  @${(mark.at / 1000).toFixed(1)}s ${mark.kind} ${mark.procedure ?? ''}`);
    }
    if (typeof args.json === 'string') {
        writeFileSync(
            args.json,
            JSON.stringify(
                { base, counts: Object.fromEntries(counts), events, measured, scenario, target },
                null,
                2
            )
        );
    }
}
