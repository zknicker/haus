import {
    libraryRows,
    librarySection,
    openWithKeyboard,
    pickLibraryFilter,
    seedArtifactLibrary,
} from '../support/artifacts.ts';
import { createTestServer, runPsql } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('Drive opens on click or Return, selects on Command-click, and Back walks the tab history', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'artifact-navigation';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Navigation',
        slug,
    });
    await seedArtifactLibrary(page, session, server.id);
    await client.artifact.move.mutate({
        from: 'haus/starter-kit/scripts/setup.sh',
        serverId: server.id,
        to: 'haus/starter-kit/scripts/a/b/c/setup.sh',
    });
    await page.goto(`/s/${slug}/artifacts?folder=haus`);
    const folders = librarySection(page, 'Folders');
    const back = page.getByRole('button', { name: 'Back', exact: true });
    const forward = page.getByRole('button', { name: 'Forward', exact: true });
    await expect(back).toBeEnabled();
    await expect(forward).toBeDisabled();

    const starterKit = folders.getByRole('row', { name: 'starter-kit' });
    await starterKit.click({ modifiers: ['ControlOrMeta'] });
    await expect(starterKit).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts\\?folder=haus$`, 'u'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit$/u);
    await expect(back).toBeEnabled();

    await pickLibraryFilter(page, 'File type', 'Documents');
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit&kind=documents$/u);
    await page.getByRole('button', { name: 'Filter (1 on)', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Clear filters', exact: true }).click();

    await folders.getByRole('row', { name: 'scripts' }).click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);
    let path = 'folder=haus%2Fstarter-kit%2Fscripts';
    for (const name of ['a', 'b', 'c']) {
        await openWithKeyboard(folders.getByRole('row', { name }));
        path = `${path}%2F${name}`;
        await expect(page).toHaveURL(new RegExp(`${path}$`, 'u'));
    }

    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.locator('a[href]')).toHaveText(['Haus', 'Drive']);
    const folderPath = page.getByRole('list', { name: 'File path' });
    await expect(folderPath.locator('a[href]')).toHaveText(['All files', 'b']);
    await expect(folderPath.getByRole('listitem').last()).toHaveText('c');
    await folderPath.getByRole('button', { name: 'Show enclosing places' }).click();
    const enclosing = page.getByRole('menu', { name: 'Enclosing places' });
    await expect(enclosing.getByRole('menuitem')).toHaveText(['starter-kit', 'scripts', 'a']);
    await enclosing.getByRole('menuitem', { name: 'scripts' }).click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);

    await back.click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts%2Fa%2Fb%2Fc$/u);
    await forward.click();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts$/u);
    await expect(forward).toBeDisabled();
    await page.goBack();
    await expect(page).toHaveURL(/folder=haus%2Fstarter-kit%2Fscripts%2Fa%2Fb%2Fc$/u);
    await expect(forward).toBeEnabled();

    await page.goto(`/s/${slug}/artifacts?folder=haus`);
    const rows = libraryRows(librarySection(page, 'Today'));
    await rows.nth(0).click({ modifiers: ['ControlOrMeta'] });
    await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts\\?folder=haus$`, 'u'));
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'false');
    await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts/art_`, 'u'));

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts\\?folder=haus$`, 'u'));
    await rows.filter({ hasText: 'notes.txt' }).click();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts/art_${server.id}_report`, 'u'));
});

test('right-clicking an item selects it and offers only the actions this member can run', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'artifact-context-menu';
    const { server, session } = await createTestServer(page, { displayName: 'Context', slug });
    await seedArtifactLibrary(page, session, server.id);
    await page.goto(`/s/${slug}/artifacts?folder=haus%2Fstarter-kit%2Fscripts`);
    const today = librarySection(page, 'Today');
    const agentFile = today.getByRole('row', { name: /tm_check\.py/u });

    await agentFile.click({ button: 'right' });
    await expect(agentFile).toHaveAttribute('aria-selected', 'true');
    const fileActions = [
        'Open',
        'Download',
        'Copy link',
        'Copy public link',
        'Copy path',
        'Rename',
        'Move to…',
        'History',
        'Delete…',
    ];
    const menuItems = page.getByRole('menu').getByRole('menuitem');
    await expect(menuItems).toHaveText(fileActions);
    await page.keyboard.press('Escape');
    await agentFile.getByRole('button', { name: 'Actions for tm_check.py' }).click();
    await expect(menuItems).toHaveText(fileActions);
    await page.keyboard.press('Escape');

    const setup = today.getByRole('row', { name: /setup\.sh/u });
    await agentFile.click({ modifiers: ['ControlOrMeta'] });
    await setup.click({ modifiers: ['ControlOrMeta'] });
    await expect(today.locator('[role="row"][aria-selected="true"]')).toHaveCount(1);
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Move to…' }).click();
    const move = page.getByRole('dialog');
    await expect(move.getByRole('heading')).toHaveText('Move “setup.sh”');
    await move
        .getByRole('navigation', { name: 'Destination folder' })
        .getByText('starter-kit')
        .click();
    await move.getByRole('option', { name: 'assets' }).click();
    await move.getByRole('button', { name: 'Move here' }).click();
    await expect(today.getByRole('row', { name: /setup\.sh/u })).toHaveCount(0);

    await agentFile.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Delete…' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('Delete “tm_check.py”?');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toHaveCount(0);

    runPsql(
        session.databaseUrl,
        `update server_memberships set role = 'member'
         where server_id = '${server.id}'
           and user_id = (select id from users where id = 'usr_e2e_human')`
    );
    await page.reload();
    await agentFile.click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Delete…' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.mouse.click(900, 900, { button: 'right' });
    await expect(menuItems).toHaveText(['Upload files…', 'Upload folder…', 'Recently deleted']);
});

test.describe('on a touch screen', () => {
    test.use({ hasTouch: true });

    test('a tap opens a folder at once', async ({ page }) => {
        const slug = 'artifact-touch';
        const { server, session } = await createTestServer(page, { displayName: 'Touch', slug });
        await seedArtifactLibrary(page, session, server.id);
        await page.goto(`/s/${slug}/artifacts`);
        await librarySection(page, 'Folders').getByRole('row', { name: 'Haus' }).tap();
        await expect(page).toHaveURL(/folder=haus$/u);
        await librarySection(page, 'Folders').getByRole('row', { name: 'docs' }).tap();
        await expect(page).toHaveURL(/folder=haus%2Fdocs$/u);
    });
});
