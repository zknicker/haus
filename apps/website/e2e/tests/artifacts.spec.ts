import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    libraryRows,
    librarySection,
    openWithKeyboard,
    pickLibraryFilter,
    routeArtifactUploads,
    seedArtifactLibrary,
    seededArtifactAgent,
} from '../support/artifacts.ts';
import { createTestServer, openSection, runPsql, sectionLink } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('a Server member opens the shared library and reloads its stable address', async ({
    page,
}) => {
    const slug = 'artifact-library-smoke';
    const { client, server } = await createTestServer(page, {
        displayName: 'Artifact Library Smoke',
        slug,
    });

    await openSection(page, 'Drive');
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts$`, 'u'));
    const folders = librarySection(page, 'Folders');
    await expect(folders.getByRole('row')).toHaveText(driveRootTiles);
    await folders.getByRole('row', { name: 'Haus' }).click();
    await expect(page).toHaveURL(/folder=haus$/u);
    await expect(page.getByRole('heading', { name: 'No files yet' })).toBeVisible();
    const emptyActions = page.locator('.library-empty').getByRole('button');
    await expect(emptyActions).toHaveText(['Add instructions', 'New file', 'New folder', 'Upload']);
    expect(await client.artifact.list.query({ serverId: server.id })).toEqual({
        artifacts: [],
        folders: [],
        next_offset: null,
        public_links: {},
        summary: { folders: 0, files_in_folders: 0, files: 0, size_bytes: 0 },
    });
    expect(await client.artifact.creators.query({ serverId: server.id })).toEqual({
        creators: [],
    });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'No files yet' })).toBeVisible();

    await openSection(page, 'Tasks');
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/tasks$`, 'u'));
    await openSection(page, 'Drive');
    await expect(folders.getByRole('row')).toHaveText(driveRootTiles);
});

test('members browse folders in Drive, filter by kind and creator, search, and open a file', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'artifact-media-library';
    const { server, session } = await createTestServer(page, {
        displayName: 'Media Library',
        slug,
    });
    const { conceptId } = await seedArtifactLibrary(page, session, server.id);
    // The seeded Agent joins the shell's Agent list on a fresh load.
    await page.reload();
    await openSection(page, 'Drive');
    const folders = librarySection(page, 'Folders');
    await folders.getByRole('row', { name: 'Haus' }).click();
    await expect(page).toHaveURL(/folder=haus$/u);

    // A folder holds its child folders, then only the files directly in it.
    const today = librarySection(page, 'Today');
    await expect(libraryRows(today)).toHaveCount(7);
    // One line: the title after the name, then the Updated by, Modified, and Size cells.
    const concept = today.getByRole('row', { name: 'concept.png' });
    await expect(concept.getByText('Concept render', { exact: true })).toBeVisible();
    await expect(
        concept.getByText(/^(?:You|just now|2 KB)$/u).filter({ visible: true })
    ).toHaveText(['You', 'just now', '2 KB']);
    await expect(folders.getByRole('row')).toHaveText([/docs\s*1 file/u, /starter-kit\s*4 files/u]);

    await openWithKeyboard(folders.getByRole('row', { name: 'starter-kit' }));
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit$/u);
    // Newest first: the seed writes scripts after assets.
    await expect(folders.getByRole('row')).toHaveText([/scripts\s*2 files/u, /assets\s*1 file/u]);
    await expect(libraryRows(today)).toHaveText([/README\.md/u]);
    await openWithKeyboard(folders.getByRole('row', { name: 'scripts' }));
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);
    await expect(libraryRows(today)).toHaveCount(2);
    await expect(folders).toHaveCount(0);

    // The band stops at the area; the path row is the folder trail, each folder above a way back.
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('listitem')).toHaveText(['Haus', 'Drive', 'Haus']);
    const folderPath = page.getByRole('list', { name: 'File path' });
    await expect(folderPath.getByRole('listitem')).toHaveText([
        'All files',
        'starter-kit',
        'scripts',
    ]);

    await pickLibraryFilter(page, 'Created by', seededArtifactAgent);
    await expect(page).toHaveURL(/creator=agent%3A/u);
    await expect(libraryRows(today)).toHaveText([/tm_check\.py/u]);
    await page.reload();
    await expect(libraryRows(today)).toHaveText([/tm_check\.py/u]);
    await pickLibraryFilter(page, 'Created by', 'Anyone');
    await expect(libraryRows(today)).toHaveCount(2);

    await folderPath.getByRole('link', { name: 'starter-kit', exact: true }).click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit$/u);
    await page.goBack();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);
    await folderPath.getByRole('link', { name: 'All files', exact: true }).click();
    await expect(page).toHaveURL(/folder=haus$/u);

    // Inside an area the tree's filter is the search: it covers the whole area.
    const filter = page.getByRole('searchbox', { name: 'Filter names and paths' });
    await filter.fill('logo');
    const tree = page.getByRole('treegrid', { name: 'Files in Haus' });
    await expect(tree.getByRole('row', { name: 'logo.png' })).toBeVisible();
    await expect(tree.getByRole('row', { name: 'assets' })).toBeVisible();
    await filter.fill('');

    await pickLibraryFilter(page, 'File type', 'Images');
    await expect(libraryRows(today)).toHaveCount(2);
    await expect(page).toHaveURL(/kind=images/u);
    // Folder counts follow the filters; folders without a match disappear.
    await expect(folders.getByRole('row')).toHaveText([/starter-kit\s*1 file/u]);

    await page.getByRole('button', { name: 'Display', exact: true }).click();
    await page.getByRole('menuitemradio', { name: 'Grid', exact: true }).click();
    const tile = today.getByRole('row', { name: 'concept.png' });
    await expect(tile.locator('img.artifact-cover')).toBeVisible();
    await page.screenshot({ path: '/tmp/haus-artifacts-library.png', animations: 'disabled' });

    await tile.click();
    await expect(folderPath).toContainText('concept.png');
    await expect(page.getByRole('img', { name: 'Concept render', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'History', exact: true }).click();
    const details = page.getByRole('complementary', { name: 'File details' });
    await details.getByRole('tab', { name: 'Details', exact: true }).click();
    await expect(details).toContainText('Created by');
    await details.getByRole('tab', { name: 'History', exact: true }).click();
    await details.getByRole('link', { name: 'View revision 1', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${conceptId}\\?.*&revision=.*_r1#revisions$`, 'u'));
    await expect(page.getByText('Revision 1 ·', { exact: false })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Revision 1 ·', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Open latest', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${conceptId}\\?kind=images&in=haus$`, 'u'));
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(details.getByText('Viewing')).toBeVisible();
    await page.screenshot({ path: '/tmp/haus-artifacts-viewer.png' });

    await page.getByRole('button', { name: 'Expand Concept render', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Zoom out', exact: true })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.setViewportSize({ width: 420, height: 900 });
    await expect(details).toBeVisible();
    // Latest ← fixed revision ← viewer ← the filtered library the file was opened from.
    await page.goBack();
    await page.goBack();
    await page.goBack();
    await expect(page).toHaveURL(/kind=images/u);
    // A narrow band folds the layout switch into the Filter menu, which names the open choice.
    await page.getByRole('button', { name: 'Filter (1 on)', exact: true }).click();
    await expect(page.getByRole('menuitem', { name: /File type\s*Images/u })).toBeVisible();
});

test('a viewer names the file by its path in Drive, each folder a way back', async ({ page }) => {
    const slug = 'artifact-viewer-path';
    const { server, session } = await createTestServer(page, { displayName: 'Viewer Path', slug });
    await seedArtifactLibrary(page, session, server.id);
    await page.goto(`/s/${slug}/artifacts/art_${server.id}_tmcheck`);
    const filePath = page.getByRole('list', { name: 'File path' });
    await expect(filePath).toContainText('tm_check.py');
    await filePath.getByRole('link', { name: 'scripts', exact: true }).click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);
    await expect(libraryRows(librarySection(page, 'Today'))).toHaveCount(2);
});

test('members upload files and folders into the open folder, replace, and rename', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'artifact-uploads';
    const { server, session } = await createTestServer(page, { displayName: 'Uploads', slug });
    await seedArtifactLibrary(page, session, server.id);
    await routeArtifactUploads(page, session.databaseUrl, server.id);
    await page.goto(`/s/${slug}/artifacts?folder=haus%2Fstarter-kit%2Fscripts`);
    const today = librarySection(page, 'Today');
    await expect(libraryRows(today)).toHaveCount(2);

    // A picked folder keeps its structure; OS noise never uploads.
    const folder = mkdtempSync(join(tmpdir(), 'haus-artifact-upload-'));
    mkdirSync(join(folder, 'tools', 'data'), { recursive: true });
    writeFileSync(join(folder, 'tools', 'lint.py'), 'print("lint")\n');
    writeFileSync(join(folder, 'tools', 'data', 'rules.json'), '{"rules": []}\n');
    writeFileSync(join(folder, 'tools', '.DS_Store'), 'noise');
    const folderPick = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Folder…', exact: true }).click();
    await (await folderPick).setFiles(join(folder, 'tools'));
    await expect(page.getByText('Uploaded 2 files')).toBeVisible();
    const folders = librarySection(page, 'Folders');
    await expect(folders.getByRole('row')).toHaveText([/tools\s*2 files/u]);

    // An existing name asks once; Replace overwrites it, new files land either way.
    const filesPick = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Files…', exact: true }).click();
    await (
        await filesPick
    ).setFiles([
        { buffer: Buffer.from('#!/bin/sh\n'), mimeType: 'text/x-shellscript', name: 'setup.sh' },
        { buffer: Buffer.from('new'), mimeType: 'text/plain', name: 'new.txt' },
    ]);
    const confirm = page.getByRole('alertdialog', { name: 'Replace 1 file?' });
    await expect(confirm).toContainText('Replace 1 file?');
    await expect(confirm).toContainText('1 new file will be added either way.');
    await expect(confirm.getByRole('list', { name: 'Files to replace' })).toHaveText('setup.sh');
    await confirm.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(page.getByText('Uploaded 2 files').last()).toBeVisible();
    await expect(libraryRows(today)).toHaveCount(3);
    const setupRevisions = runPsql(
        session.databaseUrl,
        `select next_revision from artifacts where id = 'art_${server.id}_setup'`
    );
    expect(setupRevisions).toBe('4');

    // Rename edits the name in place; Return commits without opening the file.
    await today.getByRole('button', { name: 'Actions for new.txt', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
    const inline = page.getByRole('textbox', { name: 'Rename new.txt' });
    await inline.fill('renamed.txt');
    await inline.press('Enter');
    await expect(today.getByRole('row', { name: 'renamed.txt' })).toBeVisible();
    await expect(today.getByRole('row', { name: 'new.txt' })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts\\?folder=`, 'u'));

    // F2 renames the selected folder in place.
    await folders.getByRole('row', { name: 'tools' }).click({ modifiers: ['ControlOrMeta'] });
    await page.keyboard.press('F2');
    const folderName = page.getByRole('textbox', { name: 'Rename tools' });
    await folderName.fill('utilities');
    await folderName.press('Enter');
    await expect(folders.getByRole('row')).toHaveText([/utilities\s*2 files/u]);
});

test('text artifacts render inline like workspace files, and oversize text offers a download', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'artifact-text-viewer';
    const { server, session } = await createTestServer(page, {
        displayName: 'Text Viewer',
        slug,
    });
    await seedArtifactLibrary(page, session, server.id);
    await openSection(page, 'Drive');
    await librarySection(page, 'Folders').getByRole('row', { name: 'Haus' }).click();
    const today = librarySection(page, 'Today');
    const preview = page.getByRole('region', { name: 'File preview' });

    await openWithKeyboard(today.getByRole('row', { name: 'readme.md' }));
    await expect(preview.getByRole('heading', { name: 'Release notes' })).toBeVisible();
    await expect(preview.locator('strong')).toHaveText('inline text previews');

    await page.goBack();
    await openWithKeyboard(today.getByRole('row', { name: 'notes.txt' }));
    await expect(preview.getByRole('textbox')).toHaveValue(/revision two/u);

    await page.goBack();
    await today.getByRole('row', { name: 'server.log' }).click();
    await expect(preview).toContainText('Too large to preview.');
    await expect(preview.getByRole('button', { name: 'Download' })).toBeVisible();
});

test('an unavailable fixed revision reports an error within the persistent Server shell', async ({
    page,
}) => {
    const slug = 'artifact-revision-smoke';
    await createTestServer(page, { displayName: 'Artifact Revision Smoke', slug });

    await page.goto(`/s/${slug}/artifacts/art_missing?revision=rev_missing`);
    await expect(page.getByRole('alert')).toContainText('File or revision was not found.');
    await expect(sectionLink(page, 'Drive')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('File or revision was not found.');
    await openSection(page, 'Drive');
    await expect(librarySection(page, 'Folders').getByRole('row')).toHaveText(driveRootTiles);
});

const driveRootTiles = [/Haus\s*Empty/u, /Projects\s*Empty/u, /Captains\s*Empty/u];
