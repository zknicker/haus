import { randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { assertOpaqueId } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface SharingState {
    access: string;
    copyEnabled: boolean;
    disableEnabled: boolean;
    link: string | null;
}

interface SharingReport {
    artifactID: string;
    before: SharingState;
    copied: SharingState;
    copiedNotice: string;
    copiedURL: string;
    dialogLabel: string;
    dialogRole: string;
    disabledNotice: string;
    doneClosed: boolean;
    escapeClosed: boolean;
    focusAfterRevoke: boolean;
    keyLoopContained: boolean;
    pasteboardIsolated: boolean;
    reloaded: SharingState;
    reopened: SharingState;
    revoked: SharingState;
}

const privateState = {
    access: 'Private',
    copyEnabled: true,
    disableEnabled: false,
    link: null,
};
const publicURL = /^http:\/\/[^/]+\/f\/[A-Za-z0-9_-]{32}$/u;

parity('drive.sharing', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { client, serverId } = fixture;
        const suffix = randomBytes(4).toString('hex');
        const artifactId = `art_nova_sharing_${suffix}`;
        const filename = `brief-${suffix}.md`;
        const path = `nova-sharing/${filename}`;
        assertOpaqueId(artifactId);
        fixture.sql(`
            insert into artifacts (id, server_id, path, path_key, creator_agent_id, creator_user_id, current_revision_id, next_revision)
            values (${sqlString(artifactId)}, '${serverId}', ${sqlString(path)}, lower(${sqlString(path)}), null, '${fixture.owner}', ${sqlString(artifactId + '_r1')}, 2);
            insert into artifact_revisions (id, artifact_id, server_id, author_agent_id, author_user_id, author_key, byte_size, content_type, filename, object_key, request_id, reserved_bytes, revision_number, sha256, state, title)
            values (${sqlString(artifactId + '_r1')}, ${sqlString(artifactId)}, '${serverId}', null, '${fixture.owner}', 'human:${fixture.owner}', 64, 'text/markdown', ${sqlString(filename)}, ${sqlString('test/' + artifactId + '/1')}, ${sqlString(artifactId + '_request_1')}, 0, 1, repeat('b', 64), 'ready', ${sqlString(filename)});
        `);
        const serverLink = async () =>
            (await client.artifact.publicLink.query({ artifact_id: artifactId, serverId })).link;
        const slug = fixture.sql(`select slug from servers where id='${serverId}'`);
        expect(await serverLink()).toBeNull();

        await openFile(page, slug, artifactId, filename);
        await expect(page.getByText('Public link', { exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'File options' }).click();
        await expect(page.getByRole('menuitem', { name: 'Copy public link' })).toBeEnabled();
        await page.keyboard.press('Escape');
        await client.artifact.share.mutate({ artifact_id: artifactId, serverId });
        await page.reload();
        await openFile(page, slug, artifactId, filename);
        const electronLink = await serverLink();
        expect(electronLink?.url).toMatch(publicURL);
        await expect(page.getByText('Public link', { exact: true })).toBeVisible();
        await fileMenu(page, 'Disable public link');
        await expect(page.getByText('Public link disabled')).toBeVisible();
        await expect(page.getByText('Public link', { exact: true })).toHaveCount(0);
        expect(await serverLink()).toBeNull();

        const result = await novaChat<SharingReport>(run, 'sharing', chatMarkers(), {
            artifactID: artifactId,
            filename,
            path,
        });
        expect(result).toMatchObject({
            artifactID: artifactId,
            before: privateState,
            copiedNotice: 'Public link copied',
            dialogLabel: `Share “${filename}”`,
            dialogRole: 'AXDialog',
            disabledNotice: 'Public link disabled',
            doneClosed: true,
            escapeClosed: true,
            focusAfterRevoke: true,
            keyLoopContained: true,
            pasteboardIsolated: true,
            reloaded: privateState,
            revoked: privateState,
        });
        expect(result.copiedURL).toMatch(publicURL);
        expect(result.copiedURL).not.toBe(electronLink?.url);
        expect(result.copied).toEqual({
            access: 'Public link',
            copyEnabled: true,
            disableEnabled: true,
            link: result.copiedURL,
        });
        expect(result.reopened).toEqual(result.copied);
        expect(await serverLink()).toBeNull();
        expect(
            fixture.sql(
                `select public_token is null from artifacts where id=${sqlString(artifactId)}`
            )
        ).toBe('t');
        await verifyNovaCaptures(app, run.output, ['nova.png']);

        await page.reload();
        await openFile(page, slug, artifactId, filename);
        await expect(page.getByText('Public link', { exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'File options' }).click();
        await expect(page.getByRole('menuitem', { name: 'Copy public link' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Disable public link' })).toHaveCount(0);
        await page.keyboard.press('Escape');
        return { ...result, electronStatus: 'Private', electronClipboard: 'unexercised' };
    })
);

async function openFile(page: Page, slug: string, artifactId: string, filename: string) {
    await page.evaluate(
        ({ id, server }) => {
            location.hash = '/s/' + server + '/artifacts/' + id;
        },
        { id: artifactId, server: slug }
    );
    await expect(page.getByRole('list', { name: 'File path' })).toContainText(filename, {
        timeout: 15_000,
    });
}

async function fileMenu(page: Page, item: 'Copy public link' | 'Disable public link') {
    await page.getByRole('button', { name: 'File options' }).click();
    await page.getByRole('menuitem', { name: item }).click();
}
