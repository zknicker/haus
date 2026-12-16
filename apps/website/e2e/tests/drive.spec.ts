import { seededArtifactText } from '../support/artifact-transport.ts';
import {
    libraryRows,
    librarySection,
    openWithKeyboard,
    seedArtifactLibrary,
    seededArtifactAgent,
} from '../support/artifacts.ts';
import { createTestServer, openSection } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('a member walks Drive from its areas to a file, compares two revisions, and restores the older', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'drive-page';
    const { server, session } = await createTestServer(page, { displayName: 'Drive Page', slug });
    const { notesId } = await seedArtifactLibrary(page, session, server.id);
    await page.reload();
    await openSection(page, 'Drive');
    const folders = librarySection(page, 'Folders');
    const add = page.getByRole('button', { name: 'Add', exact: true });
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });

    await expect(folders.getByRole('row')).toHaveText([
        /Haus\s*12 files/u,
        /Projects\s*Empty/u,
        /Captains\s*Empty/u,
    ]);
    await expect(add).toHaveCount(0);
    const fileType = page.getByRole('button', { name: 'Filter', exact: true });
    await expect(fileType).toHaveCount(0);

    await openWithKeyboard(folders.getByRole('row', { name: 'Captains' }));
    await expect(page).toHaveURL(/folder=agents$/u);
    await expect(folders.getByRole('row')).toHaveText([
        new RegExp(`${seededArtifactAgent}\\s*Empty`, 'u'),
    ]);
    await expect(add).toHaveCount(0);

    await trail.getByRole('link', { name: 'Drive', exact: true }).click();
    await openWithKeyboard(folders.getByRole('row', { name: 'Haus' }));
    await add.click();
    const menu = page.getByRole('menu', { name: 'Add' });
    await expect(menu.getByRole('menuitem')).toHaveText([
        'New file',
        'New folder…',
        'Upload files…',
        'Upload folder…',
        'Recently deleted',
    ]);
    await page.keyboard.press('Escape');
    await expect(fileType).toBeVisible();
    await libraryRows(librarySection(page, 'Today')).filter({ hasText: 'notes.txt' }).click();
    await expect(page).toHaveURL(new RegExp(`/artifacts/${notesId}\\?in=haus$`, 'u'));
    const source = page.getByRole('textbox', { name: 'Source of notes.txt' });
    await expect.poll(() => source.inputValue()).toContain(seededArtifactText.notes);

    await page.getByRole('button', { name: 'File options' }).click();
    await expect(page.getByRole('menuitem', { name: 'Download', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page).toHaveURL(/#revisions$/u);
    const details = page.getByRole('complementary', { name: 'File details' });
    const revisions = details.getByText(/^Revision \d+$/u);
    await expect(revisions).toHaveText(['Revision 2', 'Revision 1']);

    await details.getByRole('button', { name: 'Revision 2 actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Compare', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`compare=${notesId}_r1`, 'u'));
    const changes = page.getByRole('region', { name: 'Changes' });
    await expect(changes.getByText(seededArtifactText.notesFirst)).toBeVisible();
    await expect(changes.getByText(seededArtifactText.notes)).toBeVisible();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page).not.toHaveURL(/compare=/u);
    await expect(changes).toHaveCount(0);
    await expect.poll(() => source.inputValue()).toContain(seededArtifactText.notes);

    await details.getByRole('button', { name: 'Revision 1 actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Restore', exact: true }).click();
    await expect(page.getByText('Restored as revision 3')).toBeVisible();
    await expect(revisions).toHaveText(['Revision 3', 'Revision 2', 'Revision 1']);
});
