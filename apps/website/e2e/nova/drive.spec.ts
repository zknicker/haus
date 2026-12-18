import { randomUUID } from 'node:crypto';
import { appSessionSchema } from '@haus/api/app-session';
import { expect } from '@playwright/test';
import { libraryRows, librarySection } from '../support/artifacts.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity, type Run } from './journey.ts';
import { setupOwner } from './owner.ts';

interface DriveReport {
    dialogLabel: string;
    tableLabel: string;
    trail: string;
    initial: string[];
    uploaded: string[];
    selected: string[];
    toggled: string[];
    menu: string[];
    menuTitle: string;
    status: string;
    dropOperation: string;
    remaining: string[];
    destination: string[];
    tabStayedInDialog: boolean;
    escapeRestoredFocus: boolean;
}

parity('drive.files', (run) =>
    run.electron(async (page, app) => {
        const { client, serverId } = await setupOwner(run);
        const token = await ownerToken(run);
        const name = `drive-${randomUUID().slice(0, 8)}`;
        const folder = `haus/${name}`;
        for (const path of [
            `${folder}/docs/guide.md`,
            `${folder}/notes.txt`,
            `${folder}/readme.md`,
        ]) {
            await publish(run, serverId, token, path);
        }
        const request = {
            root: 'haus',
            folder,
            target: 'docs',
            menuFile: 'notes.txt',
            dropped: ['dropped-a.txt', 'dropped-b.txt'],
            moved: ['notes.txt', 'readme.md'],
        };
        const novaDrive = await novaChat<DriveReport>(run, 'drive', chatMarkers(), request);
        const remaining = ['docs', 'dropped-a.txt', 'dropped-b.txt'];
        expect(novaDrive).toEqual({
            dialogLabel: 'Drive',
            tableLabel: 'Drive',
            trail: `Haus › ${name}`,
            initial: ['docs', 'notes.txt', 'readme.md'],
            uploaded: ['docs', 'dropped-a.txt', 'dropped-b.txt', 'notes.txt', 'readme.md'],
            selected: ['dropped-a.txt', 'notes.txt', 'readme.md'],
            toggled: ['notes.txt', 'readme.md'],
            menu: ['Revisions…', 'Sharing…'],
            menuTitle: 'Actions for notes.txt',
            status: 'Uploaded 2 files.',
            dropOperation: 'copy',
            remaining,
            destination: ['guide.md', 'notes.txt', 'readme.md'],
            tabStayedInDialog: true,
            escapeRestoredFocus: true,
        });
        const list = async (prefix: string) =>
            (await client.artifact.list.query({ limit: 200, prefix, serverId })).artifacts
                .map((file) => file.path)
                .sort();
        expect(await list(`${folder}/docs`)).toEqual([
            `${folder}/docs/guide.md`,
            `${folder}/docs/notes.txt`,
            `${folder}/docs/readme.md`,
        ]);
        expect(await list(folder)).toEqual([`${folder}/dropped-a.txt`, `${folder}/dropped-b.txt`]);

        await page.keyboard.press('Alt+Meta+Digit4');
        const roots = page.locator('.artifact-folder-list-row:visible');
        await roots.filter({ hasText: /^Haus/u }).click();
        await librarySection(page, 'Folders').getByRole('row', { name }).click();
        const items = libraryRows(page.getByRole('grid', { name: 'Drive' }));
        await expect(items).toHaveCount(remaining.length, { timeout: 15_000 });
        for (const item of remaining) {
            await expect(items.filter({ hasText: item })).toHaveCount(1);
        }
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return { folder, novaDrive, electron: { rows: await items.allInnerTexts() } };
    })
);

async function ownerToken(run: Run) {
    const response = await fetch(`http://127.0.0.1:${run.port}/auth/dev/session`);
    expect(response.ok).toBe(true);
    return appSessionSchema.parse(await response.json()).accessToken;
}

async function publish(run: Run, serverId: string, token: string, path: string) {
    const url = new URL(`http://127.0.0.1:${run.port}/artifacts/${serverId}/publish`);
    url.searchParams.set('path', path);
    url.searchParams.set('request_id', `upl_${randomUUID()}`);
    url.searchParams.set('content_type', 'text/plain');
    const response = await fetch(url, {
        body: `Seeded ${path}\n`,
        headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/octet-stream',
        },
        method: 'PUT',
    });
    expect(response.status, await response.text()).toBe(200);
}
