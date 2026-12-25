import type { Page } from '@playwright/test';
import {
    desktopPane,
    installDesktopBrowserStub,
    openDesktopWindow,
    sendDesktopEvent,
} from '../support/desktop-browser-stub.ts';
import { assertOpaqueId, createTestServer, openSection } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

const listingUrl = 'https://www.amazon.com/dp/B012345678';

test('with links set to open in Haus, a web link opens on the right with its address', async ({
    page,
}) => {
    await page.addInitScript(() => localStorage.setItem('haus.links.openIn', 'haus'));
    const { composer, link } = await openChatWithLink(page, 'browser-page-haus');
    const left = desktopPane(page, 'primary');
    const right = desktopPane(page, 'secondary');
    const address = right.getByRole('combobox', { exact: true, name: 'Page address' });
    await composer.fill('Keep this draft');

    await link.click();
    await expect(address).toHaveValue('amazon.com/dp/B012345678');
    await expect(composer).toHaveText('Keep this draft');
    await expect.poll(() => placedWebPages(page)).toBe(1);

    await page.keyboard.press('ControlOrMeta+l');
    await expect(address).toBeFocused();
    await address.fill('https://example.com/docs');
    await address.press('Enter');
    await expect(address).toHaveValue('example.com/docs');

    await openSection(page, 'Work');
    await expect(left.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Work');
    await expect(address).toHaveValue('example.com/docs');

    await right.getByRole('button', { exact: true, name: 'Close right side' }).click();
    await expect(right).toHaveCount(0);
    await sendDesktopEvent(page, 'history');
    await expect(composer).toHaveText('Keep this draft');
});

test('by default a web link leaves for the default browser and the window stays as it was', async ({
    page,
}) => {
    const { composer, link } = await openChatWithLink(page, 'browser-page-default');
    await link.click();
    await expect(page.locator('html')).toHaveAttribute('data-opened-externally', listingUrl);
    await expect(desktopPane(page, 'secondary')).toHaveCount(0);
    await expect(composer).toBeVisible();
});

async function openChatWithLink(page: Page, slug: string) {
    await installDesktopBrowserStub(page);
    const { client, server } = await createTestServer(page, { displayName: 'Browser page', slug });
    const chatId = server.channels.find((chat) => chat.name === 'all')?.id;
    assertOpaqueId(chatId);
    await client.chat.send.mutate({
        serverId: server.id,
        chatId,
        nonce: 'browser-link',
        content: `[Amazon listing](${listingUrl})`,
    });
    await openDesktopWindow(page, `/s/${slug}/chats/${chatId}`);
    return {
        composer: page.getByRole('textbox', { name: 'Message all' }),
        link: page.getByRole('link', { name: 'Open Amazon listing' }),
    };
}

function placedWebPages(page: Page) {
    return page.evaluate(
        () => (window as { __browserLayout?: unknown[] }).__browserLayout?.length ?? 0
    );
}
