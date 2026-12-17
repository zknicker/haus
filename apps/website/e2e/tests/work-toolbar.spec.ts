import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('Show completed hides closed columns and keeps the view on reload', async ({
    page,
}, testInfo) => {
    const slug = 'work-visibility';
    const { client, server } = await createTestServer(page, {
        displayName: 'Work visibility',
        slug,
    });
    const serverId = server.id;
    const { chat } = await client.project.create.mutate({ serverId, name: 'tech' });
    for (const state of ['todo', 'done', 'canceled'] as const) {
        await client.issue.create.mutate({
            projectId: chat.id,
            serverId,
            state,
            title: 'Example ' + state,
        });
    }
    await page.goto('/s/' + slug + '/issues?project=' + chat.id);
    const view = page.getByRole('button', { name: /Issue view/u });
    const completed = page.getByRole('menuitemcheckbox', { name: 'Show completed' });
    const done = page.getByLabel('Done issues', { exact: true });
    const canceled = page.getByLabel('Canceled issues', { exact: true });
    await expect(done).toContainText('Example done');
    await expect(canceled).toContainText('Example canceled');
    await view.click();
    await expect(completed).toBeChecked();
    const menu = page.getByRole('menu', { name: 'Issue view' });
    await menu.screenshot({ animations: 'disabled', path: testInfo.outputPath('view-menu.png') });
    await completed.press('Space');
    await expect(done).toHaveCount(0);
    await expect(canceled).toHaveCount(0);
    await expect(page.getByText('Example todo')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Example todo')).toBeVisible();
    await expect(done).toHaveCount(0);
    await view.click();
    await expect(completed).not.toBeChecked();
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('visibility.png') });
    await completed.click();
    await expect(done).toContainText('Example done');
    await expect(canceled).toContainText('Example canceled');
    await expect(page).toHaveURL(new RegExp('project=' + chat.id, 'u'));
});

test('Work keeps scope, layout and filters independent in a narrow pane', async ({
    page,
}, testInfo) => {
    const slug = 'work-controls';
    await createTestServer(page, { displayName: 'Work controls', slug });
    await page.setViewportSize({ width: 430, height: 810 });
    await page.goto('/s/' + slug + '/issues?layout=list&priority=high');
    const header = page.locator('[data-topbar-slot]');
    const view = header.getByRole('button', { name: /Issue view/u });
    await view.click();
    await page.getByRole('menuitemradio', { name: 'Assigned to me' }).click();
    await expect(view).toHaveAccessibleName('Issue view: Assigned to me, List');
    await expect(view).toBeInViewport({ ratio: 1 });
    const filter = header.getByRole('button', { name: 'Filter (1 on)' });
    await expect(filter).toBeVisible();
    const glyph = filter.locator('svg');
    const filtered = await glyph.evaluate((icon) => ({
        width: icon.getBoundingClientRect().width,
        ink: getComputedStyle(icon).color,
    }));
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('filtered.png') });
    await view.click();
    await expect(page.getByRole('menuitemradio', { name: 'Assigned to me' })).toBeChecked();
    await expect(page.getByRole('menuitemradio', { name: 'List' })).toBeChecked();
    await page.getByRole('menuitem', { name: 'Manage labels' }).click();
    await expect(page.getByRole('heading', { name: 'Issue labels' })).toBeVisible();
    await page.keyboard.press('Escape');
    await filter.click();
    await page.getByRole('menuitem', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/issues\?layout=list&view=assigned$/u);
    const cleared = header.getByRole('button', { name: 'Filter', exact: true }).locator('svg');
    await expect(cleared).toHaveCSS('width', filtered.width + 'px');
    await expect(cleared).toHaveCSS('color', filtered.ink);
    const create = header.getByRole('button', { name: 'New issue', exact: true });
    await create.hover();
    await expect(page.getByRole('tooltip')).toHaveText('New issue');
    await create.click();
    await expect(page.getByRole('heading', { name: 'New issue' })).toBeVisible();
});
