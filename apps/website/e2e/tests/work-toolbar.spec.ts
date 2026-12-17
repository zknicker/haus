import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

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
