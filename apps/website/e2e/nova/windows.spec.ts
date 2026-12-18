import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { nova, parity, setupPeer } from './journey.ts';

const tabs = (page: Page) =>
    page.getByRole('navigation', { name: 'Tabs', exact: true }).locator('.workspace-tab');

async function checkWindow(page: Page, names: string[]) {
    const strip = tabs(page);
    await expect(strip).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
        await expect(strip.nth(index).getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(strip.nth(0)).toHaveAttribute('data-active', 'true');
    await expect(page.getByRole('textbox', { name: 'Message ' + names[0] })).toBeVisible();
}

parity('shell.windows', async (run) => {
    const draft = 'Electron ' + randomUUID();
    const second = 'Nova ' + randomUUID();
    const { output } = run;
    const order = [
        ['all', 'automations'],
        ['product', 'all'],
    ];
    const fixture = await run.electron(async (page, app) => {
        await openChannel(page, 'all');
        const peer = await setupPeer();
        await page.getByRole('textbox', { name: 'Message all' }).fill(draft);
        for (const name of ['automations', 'product']) {
            await page.getByRole('row', { name, exact: true }).click({ modifiers: ['Shift'] });
            await expect(page.getByRole('textbox', { name: 'Message ' + name })).toBeVisible();
        }
        await app.evaluate(({ app: desktop }) => {
            desktop.focus = () => undefined;
            desktop.once('browser-window-created', (_, win) => {
                if (win.isFocusable()) {
                    throw new Error('Expected the offscreen comparison bundle');
                }
                win.show = () => undefined;
                win.focus = () => undefined;
            });
        });
        await tabs(page).nth(2).click({ button: 'right' });
        const opened = app.waitForEvent('window');
        await page.getByRole('menuitem', { name: 'Move to new window' }).click();
        const other = await opened;
        await expect(other.getByRole('textbox', { name: 'Message product' })).toBeVisible();
        await expect(tabs(page)).toHaveCount(2);
        await tabs(page).first().getByRole('button', { name: 'all', exact: true }).click();
        await expect(page.getByRole('textbox', { name: 'Message all' })).toHaveText(draft);
        await other.getByRole('row', { name: 'all', exact: true }).click({ modifiers: ['Shift'] });
        await expect(tabs(other)).toHaveCount(2);
        await tabs(other).first().getByRole('button', { name: 'product', exact: true }).click();
        for (const [index, current] of [page, other].entries()) {
            await checkWindow(current, order[index]);
            await current.reload();
            await checkWindow(current, order[index]);
        }
        await other.screenshot({ path: join(output, 'electron-second.png') });
        return peer;
    });
    for (const step of ['windows', 'relaunch'] as const) {
        await nova(run, step, draft, second, AbortSignal.timeout(35_000));
    }
    const snapshots = JSON.parse(readFileSync(join(output, 'nova.json'), 'utf8')) as {
        chats: string[];
        active: number;
        draft: string;
    }[];
    expect(snapshots.map((entry) => entry.chats)).toEqual(order);
    expect(snapshots.map((entry) => entry.active)).toEqual([0, 0]);
    expect(snapshots.map((entry) => entry.draft)).toEqual([draft, second]);
    expect(
        fixture.sql(`select count(*) from chat_messages where content in ('${draft}','${second}')`)
    ).toBe('0');
    return { order, active: [0, 0], electron: 'reload', nova: 'relaunch', sent: 0 };
});
