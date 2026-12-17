import { createTestServer, openNewMenuItem } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('channel icon fades follow overflow and the name field has no inner divider', async ({
    page,
}) => {
    await createTestServer(page, { displayName: 'Channel appearance', slug: 'channel-appearance' });
    await openNewMenuItem(page, 'New project');
    const name = page.getByRole('textbox', { name: 'Project name', exact: true });
    await name.fill('planning');
    await expect(page.locator('.channel-name-field .input-group__prefix')).toHaveCSS(
        'border-inline-end-width',
        '0px'
    );

    const trigger = page.getByRole('button', { name: 'Icon and color', exact: true });
    await trigger.click();
    const search = page.getByRole('searchbox', { name: 'Search icons' });
    const grid = page.locator('.channel-icon-swatches');
    await expect(grid).toBeVisible({ timeout: 15_000 });
    await expect(grid).toHaveAttribute('data-bottom-scroll', 'true');
    await expect(grid).toHaveAttribute('data-top-scroll', 'false');

    await grid.evaluate((element) => {
        element.scrollTop = element.scrollHeight / 2;
    });
    await expect(grid).toHaveAttribute('data-top-bottom-scroll', 'true');
    await grid.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
    });
    await expect(grid).toHaveAttribute('data-top-scroll', 'true');
    await expect(grid).toHaveAttribute('data-bottom-scroll', 'false');
    await grid.evaluate((element) => {
        element.scrollTop = 0;
    });
    await expect(grid).toHaveAttribute('data-top-scroll', 'false');
    await expect(grid).toHaveAttribute('data-bottom-scroll', 'true');

    await search.fill('telesc');
    const telescope = page.getByRole('button', { name: 'Telescope', exact: true });
    await telescope.click();
    await page.keyboard.press('Escape');
    await expect(grid).toHaveCount(0);
    await trigger.click();
    await expect(grid).toHaveAttribute('data-top-bottom-scroll', 'true');
    await search.fill('telesc');
    await expect(telescope).toBeVisible();
    await expect(grid.getByRole('button')).toHaveCount(1);
    await expect(grid).toHaveCSS('mask-image', 'none');

    await search.fill('no-such-icon-zzzz');
    await expect(page.getByText('No icons match.', { exact: true })).toBeVisible();
    await expect(grid).toHaveCSS('mask-image', 'none');
    await search.clear();
    await expect(grid).toHaveAttribute('data-bottom-scroll', 'true');
    await expect(grid).toHaveAttribute('data-top-scroll', 'false');
    await expect(grid).not.toHaveCSS('mask-image', 'none');
});

test('new projects suggest free keys and preview the continuing number on a custom key', async ({
    page,
}) => {
    const { client, server } = await createTestServer(page, {
        displayName: 'Project keys',
        slug: 'project-keys',
    });
    const serverId = server.id;
    const old = await client.project.create.mutate({ name: 'old', key: 'LIFE', serverId });
    await client.issue.create.mutate({ serverId, projectId: old.chat.id, title: 'First issue' });
    await client.chat.deleteChannel.mutate({ chatId: old.chat.id, confirmation: 'old', serverId });
    await client.project.create.mutate({ name: 'technology', serverId });
    await page.reload();
    await openNewMenuItem(page, 'New project');
    const name = page.getByRole('textbox', { name: 'Project name', exact: true });
    const key = page.getByRole('textbox', { name: 'Issue key', exact: true });
    const create = page.getByRole('button', { name: 'Create', exact: true });
    await name.fill('tech');
    await expect(key).toHaveValue('TECH2');
    await key.fill('tech');
    await expect(create).toBeDisabled();
    await expect(page.getByText('TECH is already in use.')).toBeVisible();
    await key.fill('1a');
    await expect(create).toBeDisabled();
    await key.clear();
    await name.fill('personal');
    await expect(key).toHaveValue('PERS');
    await key.fill('life');
    await name.fill('personal-life');
    await expect(key).toHaveValue('LIFE');
    await expect(page.getByText('Numbering continues at LIFE-2. This key is fixed.')).toBeVisible();
    await create.click();
    await expect(page.getByRole('dialog', { name: 'New project' })).toBeHidden();
    await expect
        .poll(
            async () =>
                (await client.project.list.query({ serverId })).find(
                    (p) => p.name === 'personal-life'
                )?.key
        )
        .toBe('LIFE');
});
