import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';
import { serverStateFile } from '../support/server-state.ts';
import { captainRow, runPsql } from '../support/server.ts';
import { nova, parity } from './journey.ts';

parity('shell.sidebar', async (run) => {
    const profile = `Electron ${randomUUID()}`;
    const marker = `Nova ${randomUUID()}`;
    const folder = `Studio ${marker.slice(5, 13)}`;
    const { databaseUrl } = JSON.parse(readFileSync(serverStateFile(), 'utf8'));
    const folders = () =>
        runPsql(
            databaseUrl,
            `select f.name, u.auth_subject,a.id,a.display_name from captain_folders f
        join users u on u.id=f.user_id left join captain_folder_agents m on m.folder_id=f.id
        left join agents a on a.id=m.agent_id`
        );
    const { membership, report } = await run.electron(async (page) => {
        const rows = (name: string) =>
            page.getByRole('treegrid', { name, exact: true }).getByRole('row');
        const projectRows = rows('Projects');
        const captainRows = rows('Captains');
        const all = page
            .getByRole('region', { name: 'Projects', exact: true })
            .getByRole('row')
            .first();
        await expect(all).toHaveAccessibleName('all');
        await verify(projectRows, ['ui-gallery', 'product', 'automations']);
        await expect(captainRow(page, 'Tiny')).toBeVisible();
        await expect(captainRow(page, 'Blippy')).toBeVisible();
        const projects = ['product', 'ui-gallery', 'automations'];
        const captains = (
            await captainRows.evaluateAll((nodes) =>
                nodes.map((n) => n.getAttribute('aria-label') ?? '')
            )
        ).reverse();
        expect([...captains].sort()).toEqual(['Blippy', 'Tiny']);
        const id = await captainRow(page, 'Blippy').getAttribute('data-key');
        const membership = `${folder}|dev:haus:owner|${id}|Blippy`;
        expect(folders()).toBe('');
        for (const rows of [projectRows, captainRows]) {
            await rows.first().press('Space');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Space');
        }
        await verify(projectRows, projects);
        await verify(captainRows, captains);
        await page.screenshot({ path: join(run.output, 'electron-ordered.png') });
        await captainRow(page, 'Blippy').click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'Move to folder' }).hover();
        await page.getByRole('menuitem', { name: 'New folder' }).click();
        const dialog = page.getByRole('dialog', { name: 'New folder' });
        await dialog.getByRole('textbox').fill(folder);
        await dialog.getByRole('button', { name: 'Create' }).click();
        await verify(rows(folder), ['Blippy']);
        await expect.poll(folders).toBe(membership);
        await page.reload();
        await verify(rows(folder), ['Blippy']);
        await verify(projectRows, projects);
        await verify(captainRows, ['Tiny']);
        await expect(all).toHaveAccessibleName('all');
        await page.screenshot({ path: join(run.output, 'electron-restored.png') });
        await page.getByText(folder, { exact: true }).hover();
        await page.getByRole('button', { name: `${folder} actions` }).click();
        await page.getByRole('menuitem', { name: 'Delete folder' }).click();
        await expect.poll(folders).toBe('');
        await verify(captainRows, captains);
        return {
            membership,
            report: { projects: ['all', ...projects], captains, folder, members: ['Blippy'] },
        };
    });
    writeFileSync(join(run.output, 'electron.json'), JSON.stringify(report));
    for (const step of ['sidebar', 'restore'] as const) {
        await nova(run, step, profile, marker, AbortSignal.timeout(30_000));
        expect(folders()).toBe(step === 'sidebar' ? membership : '');
    }
    expect(JSON.parse(readFileSync(join(run.output, 'nova.json'), 'utf8'))).toEqual(report);
    for (const file of ['nova-ordered.png', 'nova-restored.png', 'nova.png']) {
        expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
    }
    return { ...report, membership };
});

async function verify(rows: Locator, names: string[]) {
    await expect(rows).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
        await expect(rows.nth(index)).toHaveAccessibleName(name);
    }
}
