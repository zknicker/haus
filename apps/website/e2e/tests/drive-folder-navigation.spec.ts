import type { Page } from '@playwright/test';
import { librarySection, openWithKeyboard, seedArtifactLibrary } from '../support/artifacts.ts';
import { installDesktopBrowserStub, openDesktopWindow } from '../support/desktop-browser-stub.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

for (const shell of ['web', 'desktop'] as const) {
    test(`${shell}: moving between Drive folders keeps the shell, header, and list mounted`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        if (shell === 'desktop') {
            await installDesktopBrowserStub(page);
        }
        const slug = `drive-folder-hops-${shell}`;
        const { server, session } = await createTestServer(page, {
            displayName: 'Drive folder hops',
            slug,
        });
        await seedArtifactLibrary(page, session, server.id);
        if (shell === 'desktop') {
            await openDesktopWindow(page, `/s/${slug}/artifacts`);
        } else {
            await page.goto(`/s/${slug}/artifacts`);
        }
        const folders = librarySection(page, 'Folders');
        await expect(folders.getByRole('row', { name: 'Haus' })).toBeVisible();
        await watchDrive(page);

        await openWithKeyboard(folders.getByRole('row', { name: 'Haus' }));
        await expect(page).toHaveURL(/folder=haus$/u);
        await expect(folders.getByRole('row', { name: 'starter-kit' })).toBeVisible();
        await openWithKeyboard(folders.getByRole('row', { name: 'starter-kit' }));
        await expect(page).toHaveURL(/folder=haus%2Fstarter-kit$/u);
        await expect(folders.getByRole('row', { name: 'scripts' })).toBeVisible();
        await visibleTrail(page).getByRole('link', { exact: true, name: 'Drive' }).click();
        await expect(page).toHaveURL(/artifacts$/u);
        await expect(folders.getByRole('row', { name: 'Haus' })).toBeVisible();

        expect(await page.evaluate(() => window.__driveWatch)).toEqual({
            blankList: 0,
            remounted: [],
        });
    });
}

declare global {
    interface Window {
        __driveWatch: { blankList: number; remounted: string[] };
    }
}

function visibleTrail(page: Page) {
    return page.getByRole('navigation', { name: 'Breadcrumb' }).locator('visible=true');
}

async function watchDrive(page: Page) {
    await page.evaluate(() => {
        const visible = (selector: string) =>
            [...document.querySelectorAll<HTMLElement>(selector)].find(
                (element) => element.offsetParent !== null
            ) ?? null;
        const parts = {
            band: visible('[data-topbar-slot] > *'),
            list: visible('.artifact-library'),
            shell: visible('.app-shell-body'),
            sidebar: visible('aside'),
        };
        window.__driveWatch = { blankList: 0, remounted: [] };
        new MutationObserver(() => {
            for (const [name, element] of Object.entries(parts)) {
                if (!element?.isConnected && !window.__driveWatch.remounted.includes(name)) {
                    window.__driveWatch.remounted.push(name);
                }
            }
            if (
                parts.list?.isConnected &&
                parts.list.querySelectorAll('[role="row"]').length === 0
            ) {
                window.__driveWatch.blankList += 1;
            }
        }).observe(document.body, { childList: true, subtree: true });
    });
}
