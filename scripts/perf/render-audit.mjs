import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultBase, parseArgs, repositoryRoot, sidebarRow } from './browser-session.mjs';
import { launchAuditedElectron, openSender } from './render-audit-session.mjs';

const args = parseArgs(process.argv.slice(2));
if (typeof args.dist !== 'string') {
    throw new Error('--dist <render-count bundle> is required');
}
const base = defaultBase();
const idleMs = Number(args['idle-ms'] ?? 60_000);
const turnMs = Number(args['turn-ms'] ?? 60_000);
const top = Number(args.top ?? 15);
const reps = Number(args.reps ?? 1);
const scenarios = (
    typeof args.scenarios === 'string'
        ? args.scenarios
        : 'idle,message-open,message-other,warm-switch,agent-profile,tab-switch,agent-turn'
).split(',');
const keptChats = ['product', 'automations', 'Tiny', 'Blippy', 'haus'];

const sender = await openSender(base);
const { app, page } = await launchAuditedElectron({
    base,
    dist: path.resolve(repositoryRoot, args.dist),
    serverPort: Number(process.env.HAUS_PERF_SERVER_PORT ?? Number(new URL(base).port) + 3),
    source: args.source,
});

const scenarioRunners = {
    idle: () => measure(() => page.waitForTimeout(idleMs), { settleMs: 0 }),
    'message-open': () => measure(() => sender.send('haus', 'Render audit: shown chat')),
    'message-other': () => measure(() => sender.send('product', 'Render audit: kept chat')),
    'warm-switch': async () => {
        const there = await measure(() => clickRow('product'));
        const back = await measure(() => clickRow('haus'));
        return combine(there, back);
    },
    'agent-profile': async () => {
        const result = await measure(openAgentProfile);
        await closeLastTab();
        return result;
    },
    'tab-switch': async () => {
        await openAgentProfile();
        await page.waitForTimeout(2500);
        const tabs = page.locator('[data-tab-id]');
        await tabs.first().click();
        await page.waitForTimeout(1000);
        const toProfile = await measure(() => tabs.last().click());
        const toChat = await measure(() => tabs.first().click());
        await closeLastTab();
        return combine(toProfile, toChat);
    },
    'agent-turn': async () => {
        await clickRow('Tiny');
        await page.waitForTimeout(1500);
        const prompt = 'Render audit: reply with three short paragraphs about caching, then stop.';
        const result = await measure(() => sender.send('Tiny', prompt), { settleMs: turnMs });
        await clickRow('haus');
        return result;
    },
};

const results = {};
try {
    await keepChats();
    for (const scenario of scenarios) {
        const run = scenarioRunners[scenario];
        if (!run) {
            throw new Error(`unknown scenario ${scenario}`);
        }
        results[scenario] = await repeat(run);
        report(scenario, results[scenario]);
    }
} finally {
    await app.close().catch(() => undefined);
    await sender.browser.close().catch(() => undefined);
}
if (typeof args.out === 'string') {
    writeFileSync(path.resolve(args.out), JSON.stringify(results, null, 2));
}

async function measure(action, { settleMs = 2500 } = {}) {
    await page.evaluate(() => {
        const state = globalThis.__hausRenders;
        for (const map of [state.byName, state.roots, state.sources]) {
            map.clear();
        }
        state.total = 0;
        state.on = true;
    });
    const started = Date.now();
    await action();
    if (settleMs > 0) {
        await page.waitForTimeout(settleMs);
    }
    const counted = await page.evaluate((limit) => {
        const state = globalThis.__hausRenders;
        state.on = false;
        const sorted = (map) => [...map].sort((a, b) => b[1] - a[1]).slice(0, limit);
        return {
            roots: sorted(state.roots),
            sources: sorted(state.sources),
            top: sorted(state.byName),
            total: state.total,
        };
    }, top);
    return { ...counted, ms: Date.now() - started };
}

function combine(...runs) {
    const merge = (key) => {
        const byName = new Map();
        for (const run of runs) {
            for (const [name, count] of run[key]) {
                byName.set(name, (byName.get(name) ?? 0) + count);
            }
        }
        return [...byName].sort((a, b) => b[1] - a[1]).slice(0, top);
    };
    return {
        ms: runs.reduce((sum, run) => sum + run.ms, 0),
        parts: runs.map((run) => run.total),
        roots: merge('roots'),
        sources: merge('sources'),
        top: merge('top'),
        total: runs.reduce((sum, run) => sum + run.total, 0),
    };
}

async function repeat(run) {
    const runs = [];
    for (let rep = 0; rep < reps; rep += 1) {
        runs.push(await run());
    }
    const sorted = [...runs].sort((a, b) => a.total - b.total);
    const median = sorted[Math.floor((sorted.length - 1) / 2)];
    return { ...median, reps: runs.map((run) => run.total) };
}

function report(scenario, result) {
    const parts = result.parts ? ` (${result.parts.join(' + ')})` : '';
    const repeats = result.reps.length > 1 ? ` [reps ${result.reps.join(', ')}; median shown]` : '';
    console.log(
        `\n=== ${scenario}: ${result.total} renders${parts} over ${result.ms} ms${repeats}`
    );
    const print = ([name, count]) => console.log(`  ${String(count).padStart(6)} ${name}`);
    result.top.forEach(print);
    console.log('  -- cascade roots (own state or context):');
    result.roots.forEach(print);
    for (const [why, count] of result.sources) {
        console.log(`  source x${count}: ${why.replaceAll('\n', ' ')}`);
    }
}

async function keepChats() {
    for (const name of keptChats) {
        await clickRow(name);
        await page.waitForTimeout(1500);
    }
    await page.waitForSelector(
        '[data-slot="chat-surface"]:visible [data-slot="message-scroller-item"]'
    );
    await page.waitForTimeout(5000);
}

async function openAgentProfile() {
    await page
        .locator('[data-slot="chat-surface"]:visible button[aria-label$="\'s profile"]')
        .last()
        .click();
}

async function closeLastTab() {
    const tabs = page.locator('[data-tab-id]');
    await tabs.last().hover();
    await tabs.last().locator('button[aria-label^="Close"]').click({ force: true });
    await tabs.first().click();
    await page.waitForTimeout(1000);
}

async function clickRow(name) {
    await page.locator(sidebarRow(name)).first().click();
}
