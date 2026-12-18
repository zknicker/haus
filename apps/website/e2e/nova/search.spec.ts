import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { chatMarkers, messageRow, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface NativeSearch {
    query: string;
    messageID: string;
    chatID: string;
    otherChatID: string;
    renderedText: string;
    highlightedBeforeJump: string;
    unfilteredIDs: string[];
    filteredIDs: string[];
    otherChatStatus: string;
    loadedBeforeJump: boolean;
    staleGuard: boolean;
    stableSelection: boolean;
    escapeClears: boolean;
    escapeCloses: boolean;
    focusRestored: boolean;
    fieldLabel: string;
    resultsLabel: string;
    panelLabel: string;
}

const otherTitle = '#product';
const fillers = 60;

parity('chat.search', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const markers = chatMarkers();
        const query = `zephyr${randomUUID().replaceAll('-', '').slice(0, 12)}`;
        const target = await fixture.send(`Search target ${query}`);
        for (let index = 0; index < fillers; index += 1) {
            await fixture.send(`Search filler ${index}`);
        }
        const native = await novaChat<NativeSearch>(run, 'search', markers, {
            query,
            chatID: fixture.chatId,
            otherTitle,
            messageID: target.id,
            content: target.content,
        });
        expect(native).toMatchObject({
            query,
            messageID: target.id,
            chatID: fixture.chatId,
            renderedText: target.content,
            highlightedBeforeJump: target.id,
            otherChatStatus: `No results for “${query}”`,
            loadedBeforeJump: false,
            staleGuard: true,
            stableSelection: true,
            escapeClears: true,
            escapeCloses: true,
            focusRestored: true,
            fieldLabel: 'Search messages',
            resultsLabel: 'Search results',
            panelLabel: 'Search',
        });
        expect(native.otherChatID).not.toBe(fixture.chatId);
        expect(native.unfilteredIDs).toEqual([target.id]);
        expect(native.filteredIDs).toEqual([target.id]);

        const electron = await searchInElectron(page, run.output, {
            query,
            messageID: target.id,
            content: target.content,
        });
        expect(electron.unfilteredIDs).toEqual(native.unfilteredIDs);
        expect(electron.filteredIDs).toEqual(native.filteredIDs);
        await verifyNovaCaptures(app, run.output, ['nova-search.png', 'nova.png']);
        return { query, messageID: target.id, native, electron };
    })
);

async function searchInElectron(
    page: Page,
    output: string,
    { query, messageID, content }: { query: string; messageID: string; content: string }
) {
    await openChannel(page, 'all');
    await page.keyboard.press('Meta+k');
    const menu = page.getByRole('dialog', { name: 'Command menu' });
    await menu.getByPlaceholder('Search or run a command...').fill('Search');
    await menu
        .getByRole('menuitem')
        .filter({ has: page.getByText('Search', { exact: true }) })
        .click();
    await expect(menu).toBeHidden();
    const field = page.getByRole('searchbox', { name: 'Search messages' });
    await expect(field).toBeVisible();
    await field.fill(query);
    const results = page.getByRole('grid', { name: 'Search results' });
    await expect(results.getByRole('row').filter({ hasText: query })).toHaveCount(1);
    const unfilteredIDs = await resultIDs(page);

    await choose(page, 'Filter by chat', otherTitle);
    await expect(page.getByText(`No results for “${query}”`, { exact: true })).toBeVisible();
    await choose(page, 'Filter by chat', '#all');
    const match = results.getByRole('row').filter({ hasText: query });
    await expect(match).toHaveCount(1);
    const filteredIDs = await resultIDs(page);
    await page.screenshot({ path: join(output, 'electron-search.png') });
    await match.click();

    const row = messageRow(page, messageID);
    await expect(row).toBeInViewport();
    await expect(row).toContainText(content);
    return { menu: 'Search', unfilteredIDs, filteredIDs, renderedText: content };
}

async function choose(page: Page, filter: string, option: string) {
    await page.getByRole('button', { name: filter }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
}

function resultIDs(page: Page) {
    return page
        .getByRole('grid', { name: 'Search results' })
        .locator('[data-key]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-key') ?? ''));
}
