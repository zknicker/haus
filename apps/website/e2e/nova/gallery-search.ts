import { expect, type Locator, type Page } from '@playwright/test';

type Capture = (name: string, target: Locator, padding?: number) => Promise<void>;

export async function reviewSearch(page: Page, capture: Capture, slug: string) {
    await reviewCommandSearch(page, capture);
    await reviewChatSearch(page, capture, slug);
}

async function reviewCommandSearch(page: Page, capture: Capture) {
    const route = page.url();
    await page.keyboard.press('Meta+k');
    const menu = page.getByRole('dialog', { name: 'Command menu' });
    const input = menu.getByPlaceholder('Search or run a command...');
    await expect(input).toBeFocused();
    await input.fill('Drive');
    const drive = menu
        .getByRole('menuitem')
        .filter({ has: page.getByText('Drive', { exact: true }) });
    await expect(drive).toBeInViewport();
    await expect(input).toHaveValue('Drive');
    await page.mouse.move(0, 0);
    await capture('command-search', menu, 20);
    await input.press('ArrowDown');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('Drive');
    await expect(page).toHaveURL(route);
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(menu).toBeVisible();
    await input.pressSequentially('o');
    await input.press('ArrowDown');
    await page.keyboard.type('r');
    await expect(input).toHaveValue('or');
    await expect(input).toBeFocused();
    await expect(menu.getByRole('menuitem').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(route);
}

async function reviewChatSearch(page: Page, capture: Capture, slug: string) {
    await page.evaluate((server) => {
        location.hash = '/s/' + server + '/search';
    }, slug);
    const section = page.getByRole('region', { name: 'Search', exact: true });
    const field = page.locator('.search-band-field');
    const input = field.getByRole('searchbox', { name: 'Search messages' });
    await expect(section.getByText('Search this Server', { exact: true })).toBeVisible({
        timeout: 8000,
    });
    await input.click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');

    const query = 'novanotfound';
    await input.fill(query);
    await expect(section.getByText(`No results for “${query}”`)).toBeVisible({ timeout: 8000 });
    const clear = field.getByRole('button', { name: 'Clear search' });
    await expect(clear).toBeVisible();
    await page.mouse.move(0, 0);
    await capture('chat-search', field, 12);

    await clear.click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(section.getByText(`No results for “${query}”`)).toHaveCount(0);
    await expect(section.getByText('Search this Server', { exact: true })).toBeVisible();
    await page.mouse.move(0, 0);
    await capture('chat-search-cleared', field, 12);
}
