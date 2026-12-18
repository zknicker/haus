import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { assertOpaqueId, openChannel, openSettings } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface Totals {
    cacheReadTokens: number;
    cacheWriteTokens: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}

interface Shown {
    cacheHitRate: string;
    freshInput: string;
    output: string;
    processed: string;
}

interface NovaMetrics extends Shown {
    days: number;
    scope: string;
    totals: Totals;
}

interface NovaUsage {
    agentId: string;
    allWeek: NovaMetrics;
    covered: boolean;
    focusRestored: boolean;
    keyboard: boolean;
    month: NovaMetrics;
    options: string[];
    otherWeek: NovaMetrics;
    week: NovaMetrics;
}

const ledger = [
    { agent: 'blippy', ago: 2, cacheRead: 600, input: 1200, output: 300 },
    { agent: 'blippy', ago: 20, cacheRead: 1500, input: 6000, output: 1500 },
    { agent: 'blippy', ago: 60, cacheRead: 0, input: 40_000, output: 5000 },
    { agent: 'tiny', ago: 1, cacheRead: 200, input: 800, output: 100 },
    { agent: 'tiny', ago: 15, cacheRead: 0, input: 2000, output: 400 },
] as const;

const compact = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, notation: 'compact' });
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, style: 'percent' });

parity('settings.usage', (run) =>
    run.electron(async (page, app) => {
        const { client, serverId, sql } = await setupOwner(run);
        const roster = await client.agent.list.query({ serverId });
        const captain = roster.find((agent) => agent.handle === 'blippy');
        const other = roster.find((agent) => agent.handle === 'tiny');
        if (!(captain && other)) {
            throw new Error('The isolated Server must seed Blippy and Tiny.');
        }
        assertOpaqueId(captain.id);
        assertOpaqueId(other.id);
        const ids = { blippy: captain.id, tiny: other.id };
        sql(`insert into agent_token_usage_daily(server_id,date,agent_id,runtime_id,model_id,
                input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,total_tokens,turn_count)
            values ${ledger
                .map(
                    (row) =>
                        `('${serverId}',(now() at time zone 'utc')::date - ${row.ago},${sqlString(ids[row.agent])},
                        'codex','gpt-usage-fixture',${row.input},${row.output},${row.cacheRead},0,
                        ${row.input + row.output},1)`
                )
                .join(',')}`);
        const live = await client.stats.live.query({ serverId });
        expect(
            live.tokenUsage.breakdown
                .filter((row) => row.modelId === 'gpt-usage-fixture')
                .reduce((sum, row) => sum + row.totalTokens, 0)
        ).toBe(ledger.reduce((sum, row) => sum + row.input + row.output, 0));

        const totals = (days: number, agent: keyof typeof ids | null) => {
            const firstDay = new Date(Date.now() - (days - 1) * 86_400_000)
                .toISOString()
                .slice(0, 10);
            const rows = live.tokenUsage.breakdown.filter(
                (row) => row.date >= firstDay && (!agent || row.agentId === ids[agent])
            );
            const sum = (key: keyof Totals) => rows.reduce((total, row) => total + row[key], 0);
            return {
                inputTokens: sum('inputTokens'),
                outputTokens: sum('outputTokens'),
                totalTokens: sum('totalTokens'),
                cacheReadTokens: sum('cacheReadTokens'),
                cacheWriteTokens: sum('cacheWriteTokens'),
            };
        };
        const expected = {
            allWeek: totals(7, null),
            month: totals(30, 'blippy'),
            otherWeek: totals(7, 'tiny'),
            week: totals(7, 'blippy'),
        };

        await page.reload();
        await openChannel(page, 'all');
        await openSettings(page);
        await page.getByRole('row', { exact: true, name: 'Usage' }).click();
        await expect(page.getByText('Token usage', { exact: true })).toBeVisible();
        const shown = {
            allWeek: display(expected.allWeek),
            month: display(expected.month),
            otherWeek: display(expected.otherWeek),
            week: display(expected.week),
        };
        await chooseScope(page, captain.displayName);
        await expectShown(page, shown.month);
        await page.getByLabel('7 days', { exact: true }).click();
        await expectShown(page, shown.week);
        await chooseScope(page, 'All Captains');
        await expectShown(page, shown.allWeek);
        await chooseScope(page, other.displayName);
        await expectShown(page, shown.otherWeek);
        await chooseScope(page, captain.displayName);
        await expectShown(page, shown.week);

        const request = {
            agentId: captain.id,
            agentName: captain.displayName,
            otherId: other.id,
            otherName: other.displayName,
        };
        const nova = await novaChat<NovaUsage>(run, 'usage', chatMarkers(), request);
        expect(nova).toMatchObject({
            agentId: captain.id,
            covered: true,
            focusRestored: true,
            keyboard: true,
        });
        expect(nova.options[0]).toBe('All Captains');
        expect(nova.options).toEqual(
            expect.arrayContaining([captain.displayName, other.displayName])
        );
        const scopes = {
            allWeek: 'All Captains',
            month: captain.displayName,
            otherWeek: other.displayName,
            week: captain.displayName,
        };
        for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
            const { days, scope, totals: counted, ...visible } = nova[key];
            expect(days, `Nova ${key} range`).toBe(key === 'month' ? 30 : 7);
            expect(scope, `Nova ${key} scope`).toBe(scopes[key]);
            expect(counted, `Nova ${key} totals`).toEqual(expected[key]);
            expect(visible, `Nova ${key} metrics`).toEqual(shown[key]);
        }
        expect(statSync(join(run.output, 'nova.png')).size).toBeGreaterThan(0);
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return { electron: shown, nova };
    })
);

function display(counted: Totals) {
    return {
        cacheHitRate: percent.format(
            counted.inputTokens > 0 ? counted.cacheReadTokens / counted.inputTokens : 0
        ),
        freshInput: compact.format(Math.max(0, counted.inputTokens - counted.cacheReadTokens)),
        output: compact.format(counted.outputTokens),
        processed: compact.format(counted.totalTokens),
    };
}

async function chooseScope(page: Page, name: string) {
    const scope = page.getByRole('button', { name: /Token usage scope/u });
    await scope.press('Space');
    await page
        .getByRole('listbox')
        .getByRole('option')
        .filter({ hasText: name })
        .click({ timeout: 5000 });
    await expect(page.getByRole('button', { name: /Token usage scope/u })).toContainText(name);
}

async function expectShown(page: Page, shown: Shown) {
    await expect.poll(() => readShown(page), { timeout: 10_000 }).toEqual(shown);
}

async function readShown(page: Page) {
    const group = page
        .locator('div')
        .filter({ has: page.getByText('Processed', { exact: true }) })
        .filter({ has: page.getByText('Cache hit rate', { exact: true }) })
        .last();
    const text = (await group.innerText()).replaceAll(/\s+/gu, ' ');
    const match = /Processed (\S+) Fresh input (\S+) Output (\S+) Cache hit rate (\S+)/u.exec(text);
    if (!match) {
        return null;
    }
    const [, processed = '', freshInput = '', output = '', cacheHitRate = ''] = match;
    return { cacheHitRate, freshInput, output, processed };
}
