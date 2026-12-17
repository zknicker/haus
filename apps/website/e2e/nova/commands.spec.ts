import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';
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

        await page.getByRole('button', { name: 'Hide sidebar' }).click();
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
