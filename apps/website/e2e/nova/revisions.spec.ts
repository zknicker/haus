import { randomUUID } from 'node:crypto';
import { artifactPublishResultSchema } from '@haus/api';
import { appSessionSchema } from '@haus/api/app-session';
import { expect, type Page } from '@playwright/test';
import { libraryRows, librarySection, openWithKeyboard } from '../support/artifacts.ts';
import { assertOpaqueId, openSection } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity, type Run } from './journey.ts';
import { setupOwner } from './owner.ts';

interface RevisionsReport {
    added: string[];
    after: string[];
    before: string[];
    changesLabel: string;
    dialogLabel: string;
    doneRestoredFocus: boolean;
    escapeRestoredFocus: boolean;
    keyLoop: string[];
    keyboardSelection: boolean;
    pageCovered: boolean;
    removed: string[];
    restoredID: string;
    restoredMatchesOlder: boolean;
    restoredNumber: number;
    status: string;
}

parity('drive.revisions', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { serverId } = fixture;
        const filename = `nova-revisions-${randomUUID()}.txt`;
        const path = `haus/${filename}`;
        const olderText = `Older line ${randomUUID()}`;
        const newerText = `Newer line ${randomUUID()}`;
        const older = await publish(run, serverId, path, `Shared opening\n${olderText}\n`);
        const newer = await publish(
            run,
            serverId,
            path,
            `Shared opening\n${newerText}\n`,
            older.revision_id
        );
        expect(newer.artifact_id).toBe(older.artifact_id);
        expect([older.revision_number, newer.revision_number]).toEqual([1, 2]);
        const listed = await fixture.client.artifact.versions.query({
            artifact_id: older.artifact_id,
            serverId,
        });
        expect(listed.versions.map((version) => version.revision_id)).toEqual([
            newer.revision_id,
            older.revision_id,
        ]);

        await openSection(page, 'Drive');
        await openWithKeyboard(librarySection(page, 'Folders').getByRole('row', { name: 'Haus' }));
        await libraryRows(librarySection(page, 'Today')).filter({ hasText: filename }).click();
        await page.getByRole('button', { name: 'History', exact: true }).click();
        const revisions = electronRevisions(page);
        await expect(revisions).toHaveText(['Revision 2', 'Revision 1']);
        const details = page.getByRole('complementary', { name: 'File details' });
        await details.getByRole('button', { name: 'Revision 2 actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Compare', exact: true }).click();
        const changes = page.getByRole('region', { name: 'Changes' });
        await expect(changes).toBeVisible();
        await expect(changes).toContainText(olderText);
        await expect(changes).toContainText(newerText);
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await expect(changes).toHaveCount(0);

        const request = {
            artifactID: older.artifact_id,
            newerID: newer.revision_id,
            newerText,
            olderID: older.revision_id,
            olderText,
            path,
        };
        const result = await novaChat<RevisionsReport>(run, 'revisions', chatMarkers(), request);
        expect(result).toMatchObject({
            added: [newerText],
            after: ['Revision 3', 'Revision 2', 'Revision 1'],
            before: ['Revision 2', 'Revision 1'],
            changesLabel: 'Changes from Revision 1 to Revision 2',
            dialogLabel: 'History of ' + filename,
            doneRestoredFocus: true,
            escapeRestoredFocus: true,
            keyboardSelection: true,
            keyLoop: ['revisions.list', 'revisions.compare', 'revisions.changes', 'dialog.done'],
            pageCovered: true,
            removed: [olderText],
            restoredMatchesOlder: true,
            restoredNumber: 3,
            status: 'Restored as revision 3',
        });
        await verifyNovaCaptures(app, run.output, ['nova-compare.png', 'nova.png']);

        const saved = await fixture.client.artifact.versions.query({
            artifact_id: older.artifact_id,
            serverId,
        });
        expect(saved.versions.map((version) => version.revision_number)).toEqual([3, 2, 1]);
        const [current] = saved.versions;
        expect(current?.revision_id).toBe(result.restoredID);
        expect(current?.sha256).toBe(older.sha256);
        const text = await fixture.client.artifact.text.query({
            artifact_id: older.artifact_id,
            revision_id: result.restoredID,
            serverId,
        });
        expect(text).toEqual({ status: 'text', text: `Shared opening\n${olderText}\n` });

        await page.reload();
        await expect(page.getByRole('button', { name: 'History', exact: true })).toBeVisible();
        if (!(await details.isVisible())) {
            await page.getByRole('button', { name: 'History', exact: true }).click();
        }
        await expect(revisions).toHaveText(['Revision 3', 'Revision 2', 'Revision 1']);
        return { ...result, electronBefore: ['Revision 2', 'Revision 1'] };
    })
);

async function publish(run: Run, serverId: string, path: string, body: string, base?: string) {
    assertOpaqueId(serverId);
    const session = await fetch(`http://127.0.0.1:${run.port}/auth/dev/session`);
    expect(session.ok).toBe(true);
    const { accessToken } = appSessionSchema.parse(await session.json());
    const url = new URL(`http://127.0.0.1:${run.port}/artifacts/${serverId}/publish`);
    url.searchParams.set('path', path);
    url.searchParams.set('request_id', `nova_${randomUUID()}`);
    url.searchParams.set('content_type', 'text/plain');
    if (base) {
        url.searchParams.set('base_revision_id', base);
    }
    const response = await fetch(url, {
        body,
        headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/octet-stream',
        },
        method: 'PUT',
    });
    expect(response.status, await response.clone().text()).toBe(200);
    return artifactPublishResultSchema.parse(await response.json()).artifact;
}

function electronRevisions(page: Page) {
    return page.getByRole('complementary', { name: 'File details' }).getByText(/^Revision \d+$/u);
}
