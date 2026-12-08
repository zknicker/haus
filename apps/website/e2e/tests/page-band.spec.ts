import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('every surface leads its band with a Haus trail, and Back and Forward walk the tab history', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const slug = 'page-band';
    await createTestServer(page, { displayName: 'Page Band', slug });
    const back = page.getByRole('button', { name: 'Back', exact: true });
    const forward = page.getByRole('button', { name: 'Forward', exact: true });
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });

    const surfaces = [
        ['tasks', ['Haus', 'Tasks']],
        ['activity', ['Haus', 'Activity']],
        ['search', ['Haus', 'Search']],
        ['artifacts', ['Haus', 'Drive']],
    ] as const;
    for (const [path, crumbs] of surfaces) {
        await page.goto(`/s/${slug}/${path}`);
        await expect(trail.getByRole('listitem')).toHaveText([...crumbs]);
        await expect(trail.getByRole('link', { name: 'Haus', exact: true })).toHaveAttribute(
            'href',
            `/s/${slug}`
        );
    }

    await page.goto(`/s/${slug}/settings/profile`);
    await expect(trail).toHaveCount(0);

    await expect(forward).toBeDisabled();
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts$`, 'u'));
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/search$`, 'u'));
    await forward.click();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/artifacts$`, 'u'));
});
