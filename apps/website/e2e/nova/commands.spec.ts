import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';
import { z } from 'zod';
import { createAppTestFixture } from '../support/app-session.ts';
import { seedAgentPage } from '../support/artifacts.ts';
import { runPsql } from '../support/server.ts';
import { nova, parity } from './journey.ts';

parity('shell.commands', async (run) => {
    const electron = await run.electron(async (page) => {
        const tabs = page
            .getByRole('navigation', { name: 'Tabs', exact: true })
            .locator('.workspace-tab');
        const rail = page.getByRole('navigation', { name: 'Sections' });
        const projects = page.getByRole('treegrid', { name: 'Projects', exact: true });
        const routes: string[] = [];
        const activeRail: string[] = [];
        const visit = async (route: string, link: string) => {
            await expect(page).toHaveURL((url) => url.hash.endsWith('/' + route));
            await expect(rail.getByRole('link', { name: link, exact: true })).toHaveAttribute(
                'aria-current',
                'page'
            );
            await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeInViewport();
            await expect(projects).not.toBeInViewport();
            await expect(tabs).toHaveCount(1);
            const current = rail.locator('[aria-current="page"]');
            await expect(current).toHaveCount(1);
            activeRail.push(link);
            routes.push(route === 'artifacts' ? 'drive' : route);
        };
        await expect(projects).toBeInViewport();
        const { databaseUrl } = await createAppTestFixture();
        const [agentId, serverId] = runPsql(
            databaseUrl,
            'select id, server_id from agents order by id limit 1'
        ).split('|');
        seedAgentPage(databaseUrl, {
            serverId,
            agentId,
            id: 'art_command_sample',
            path: 'haus/guide.html',
        });

        const toggle = page.getByRole('button', { name: 'Hide sidebar' });
        const plus = page.getByRole('button', { name: 'New tab', exact: true });
        const header = page.locator('.capy-sidebar-header');
        const controls = [
            toggle,
            tabs.first(),
            plus,
            header.getByRole('button', { name: 'Search', exact: true }),
            header.getByRole('button', { name: 'New', exact: true }),
            page.getByRole('treegrid', { name: 'Team room' }).getByRole('row'),
        ];
        await expect(page.locator('.shell-rail img')).toBeVisible();
        await expect(page.locator('[data-slot="sidebar"] img').first()).toBeVisible();
        const boxes = await Promise.all(
            controls.map(async (control) => {
                await expect(control).toBeInViewport();
                const box = await control.boundingBox();
                if (!box) {
                    throw new Error('Missing shell control');
                }
                return [box.x, box.y, box.width, box.height];
            })
        );
        writeFileSync(join(run.output, 'electron-band.json'), JSON.stringify(boxes));
        await page.screenshot({ path: join(run.output, 'electron-sidebar.png') });
        await plus.click();
        await expect(tabs).toHaveCount(2);
        await expect(page.getByRole('region', { name: 'New tab' })).toBeVisible();
        await expect(tabs.last().getByRole('button', { name: /^Close /u })).toBeInViewport();
        await page.screenshot({
            animations: 'disabled',
            path: join(run.output, 'electron-new-tab.png'),
        });
        await tabs
            .last()
            .getByRole('button', { name: /^Close /u })
            .click();
        await expect(tabs).toHaveCount(1);
        await toggle.click();
        await page.keyboard.press('Meta+k');
        const menu = page.getByRole('dialog', { name: 'Command menu' });
        await menu.getByPlaceholder('Search or run a command...').fill('Drive');
        const driveCommand = menu
            .getByRole('menuitem')
            .filter({ has: page.getByText('Drive', { exact: true }) });
        await expect(driveCommand).toBeInViewport();
        await page.screenshot({ path: join(run.output, 'electron-menu.png') });
        await driveCommand.click();
        await expect(menu).toBeHidden();
        await visit('artifacts', 'Drive');
        const folders = page.locator('.artifact-folder-list-row:visible');
        const counts = folders.locator('.artifact-column__files');
        const checkDrive = async () => {
            await expect(folders.locator('.artifact-row-name')).toHaveText(
                [/^Haus/u, /^Projects/u, /^Captains/u],
                { timeout: 15_000 }
            );
            await expect(counts).toHaveText(['1', '—', '—'], { useInnerText: true });
            for (const count of await counts.all()) {
                await expect(count).toBeInViewport();
            }
        };
        await checkDrive();

        await page.keyboard.press('Alt+Meta+Digit1');
        await visit('inbox', 'Inbox');
        await expect(page.getByText('Nothing needs you', { exact: true })).toBeInViewport({
            timeout: 15_000,
        });

        await page.keyboard.press('Alt+Meta+Digit2');
        await visit('issues', 'Work');
        const issue = await visibleText(
            page
                .locator('.issue-board')
                .getByText('Ship avatar uploads end to end', { exact: true })
        );

        await page.keyboard.press('Alt+Meta+Digit3');
        await visit('tasks', 'Work');
        const task = await visibleText(
            page
                .locator('.task-list')
                .getByText('Fix the sticky sidebar unread badge', { exact: true })
        );

        await page.keyboard.press('Alt+Meta+Digit4');
        await visit('artifacts', 'Drive');
        await checkDrive();
        const drive = (await counts.allInnerTexts()).map((label) =>
            label === '—' ? 0 : Number(label)
        );

        await page.keyboard.press('Alt+Meta+Digit5');
        await visit('activity', 'Activity');
        const activity = [];
        for (const name of ['Blippy', 'Tiny']) {
            activity.push(
                await visibleText(
                    page
                        .locator('[data-log-turn] [data-log-header]')
                        .getByText(name, { exact: true })
                        .first()
                )
            );
        }

        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await visit('artifacts', 'Drive');
        await checkDrive();
        return {
            routes,
            activeRail,
            sidebarHidden: true,
            tabCount: await tabs.count(),
            openDecisions: 0,
            issue,
            task,
            drive,
            activity,
        };
    });
    writeFileSync(join(run.output, 'electron.json'), JSON.stringify(electron));
    await nova(
        run,
        'commands',
        `Electron ${randomUUID()}`,
        `Nova ${randomUUID()}`,
        AbortSignal.timeout(30_000)
    );
    expect(JSON.parse(readFileSync(join(run.output, 'nova.json'), 'utf8'))).toEqual(electron);
    const readBoxes = (app: string) =>
        z
            .array(z.array(z.number()))
            .parse(JSON.parse(readFileSync(join(run.output, app + '-band.json'), 'utf8')));
    const native = readBoxes('nova');
    const reference = readBoxes('electron');
    expect(native).toHaveLength(reference.length);
    for (const [index, box] of reference.entries()) {
        const actual = native[index];
        expect(actual).toHaveLength(box.length);
        for (const [axis, value] of box.entries()) {
            expect(
                Math.abs((actual?.[axis] ?? Number.NaN) - value),
                `Control ${index}, axis ${axis}`
            ).toBeLessThanOrEqual(1);
        }
    }
    for (const file of ['nova-menu.png', 'nova.png']) {
        expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
    }
    return electron;
});

async function visibleText(row: Locator) {
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeInViewport();
    return row.innerText();
}
