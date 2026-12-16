import { createTestCaptain } from '../support/captains.ts';
import { captainRow, createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('a captain previews a custom color, saves it across reload and can return to automatic', async ({
    page,
}) => {
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Haus',
        slug: 'captain-color',
    });
    const serverId = server.id;
    const agentId = await createTestCaptain(client, {
        databaseUrl: session.databaseUrl,
        displayName: 'George',
        handle: 'taurus',
        serverId,
    });
    await client.avatar.set.mutate({
        bytesBase64:
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        mediaType: 'image/png',
        serverId,
        target: { agentId, kind: 'agent' },
    });
    await page.reload();
    const row = captainRow(page, 'George');
    const open = async () => {
        await row.click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
        await page.getByText('Color', { exact: true }).click();
        await expect(page.getByRole('textbox', { name: 'Hex color' })).toBeHidden();
        await page.getByRole('button', { name: 'Choose Captain color' }).click();
    };
    await open();
    const input = page.getByRole('textbox', { name: 'Hex color' });
    const reset = page.getByRole('button', { name: 'Reset to automatic color' });
    await expect(reset).toBeDisabled();
    await input.fill('FFCB38');
    await input.press('Tab');
    await expect(input).toHaveValue('#FFCB38');
    await expect(page.locator('[role="dialog"] img[alt="George avatar"]')).toHaveCSS(
        'background-color',
        'rgb(255, 203, 56)'
    );
    const stored = async () => (await client.agent.get.query({ agentId, serverId })).color;
    expect(await stored()).toBeNull();
    const save = async () => {
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Captain', exact: true })).toBeHidden();
    };
    await save();
    await page.reload();
    await expect(row.locator('img')).toHaveCSS('background-color', 'rgb(255, 203, 56)');
    await page.setViewportSize({ width: 820, height: 790 });
    await open();
    await expect(input).toBeInViewport();
    await expect(reset).toBeEnabled();
    await reset.click();
    await expect(reset).toBeDisabled();
    await save();
    await expect.poll(stored).toBeNull();
});

test('a Captain handle can change independently of the display name', async ({ page }) => {
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Haus',
        slug: 'captain-handle',
    });
    const agentId = await createTestCaptain(client, {
        databaseUrl: session.databaseUrl,
        displayName: 'George',
        handle: 'taurus',
        serverId: server.id,
    });
    const open = async () => {
        await page.reload();
        await captainRow(page, 'George').click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
    };
    await open();
    const handle = page.getByRole('textbox', { name: 'Handle', exact: true });
    await expect(handle).toHaveValue('taurus');
    await handle.fill('all');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    await expect(save).toBeDisabled();
    await handle.fill('george');
    await expect(page.getByRole('status').filter({ hasText: 'agents/george/' })).toBeVisible();
    await save.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('#all');
    await expect(dialog).toContainText('@taurus will stop working');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(handle).toHaveValue('george');
    expect((await client.agent.get.query({ agentId, serverId: server.id })).handle).toBe('taurus');
    await save.click();
    await dialog.getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(handle).toBeHidden();
    expect(await client.agent.get.query({ agentId, serverId: server.id })).toMatchObject({
        displayName: 'George',
        handle: 'george',
    });
    await open();
    await expect(handle).toHaveValue('george');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('George Russell');
    await save.click();
    await expect(dialog).toContainText('another announcement');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(handle).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue(
        'George Russell'
    );
});
