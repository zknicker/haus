import { join } from 'node:path';
import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    type Attachment,
    type Files,
    type Fixture,
    readAttachments,
    stageFiles,
} from './attachment-fixtures.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface AttachmentSend {
    attachments: Attachment[];
    confirmedOffset: number;
    messageID: string;
    pendingFilenames: string[];
    pendingOffset: number;
}

parity('chat.attachments', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const markers = chatMarkers();
        const novaFiles = stageFiles(run.output, 'nova');
        const electronFiles = stageFiles(run.output, 'electron');
        const filenames = (files: Files) => files.map((file) => file.filename);
        const novaSent = await novaChat<AttachmentSend>(run, 'attachments-send', markers, {
            messageText: markers.nova,
            paths: novaFiles.map((file) => file.path),
        });
        expect(novaSent.pendingFilenames).toEqual(filenames(novaFiles));

        await openChannel(page, 'all');
        await sendInElectron(page, run.output, markers.electron, electronFiles, fixture);
        const read = () => readChatMarkers(fixture, [markers.nova, markers.electron]);
        await expect
            .poll(() => read().map(({ content }) => content))
            .toEqual([markers.nova, markers.electron]);
        const messages = read();
        expect(messages).toEqual([
            expect.objectContaining({
                id: novaSent.messageID,
                authorId: fixture.owner,
                chatId: fixture.chatId,
                content: markers.nova,
                parentId: null,
                serverId: fixture.serverId,
            }),
            expect.objectContaining({
                authorId: fixture.owner,
                chatId: fixture.chatId,
                content: markers.electron,
                parentId: null,
                serverId: fixture.serverId,
            }),
        ]);
        const electronId = messages[1]?.id ?? '';
        const novaStored = readAttachments(fixture, novaFiles, novaSent.messageID);
        const electronStored = readAttachments(fixture, electronFiles, electronId);
        expect(novaSent.attachments).toEqual(novaStored);

        await expectTiles(messageRow(page, electronId), electronFiles);
        await page.screenshot({ path: join(run.output, 'electron-attachments-confirmed.png') });
        const novaRestored = await novaChat(run, 'attachments-restore', markers, {
            filenames: filenames(novaFiles),
            messageID: novaSent.messageID,
            messageText: markers.nova,
        });
        expect(novaRestored).toEqual({
            messageID: novaSent.messageID,
            filenames: filenames(novaFiles),
            viewedFilenames: filenames(novaFiles).slice(0, 2),
        });

        await page.reload();
        await openChannel(page, 'all');
        await expectTiles(messageRow(page, novaSent.messageID), novaFiles);
        const row = messageRow(page, electronId);
        await expectTiles(row, electronFiles);
        const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
        await page.setViewportSize({ ...viewport, width: 1100 });
        const strip = row.locator('[data-slot="message-media-strip"]');
        const tiles = strip.locator('[data-media-strip-tile]');
        await expect(tiles).toHaveCount(electronFiles.length);
        await tiles.first().focus();
        for (const _tile of electronFiles.slice(1)) {
            await page.keyboard.press('ArrowRight');
        }
        await expect(tiles.last()).toBeFocused();
        await expect(tiles.last()).toBeInViewport({ ratio: 0.99 });
        await page.screenshot({ path: join(run.output, 'electron-strip-edge.png') });
        for (const _tile of electronFiles.slice(1)) {
            await page.keyboard.press('ArrowLeft');
        }
        await expect(tiles.first()).toBeFocused();
        const firstTileClipped = await tiles.first().evaluate((tile) => {
            const transcript = tile.closest('[data-slot="message-scroller-viewport"]');
            if (!transcript) {
                throw new Error('Missing chat transcript');
            }
            return tile.getBoundingClientRect().left < transcript.getBoundingClientRect().left;
        });
        await page.screenshot({ path: join(run.output, 'electron-strip-start.png') });
        await page.setViewportSize(viewport);
        await expect(tiles.first()).toBeInViewport({ ratio: 0.99 });
        const viewedFilenames = await viewImages(page, row, electronFiles);
        expect(read()).toEqual(messages);
        expect(readAttachments(fixture, electronFiles, electronId)).toEqual(electronStored);
        expect(readAttachments(fixture, novaFiles, novaSent.messageID)).toEqual(novaStored);
        await verifyNovaCaptures(app, run.output, [
            'nova-staged.png',
            'nova-attachments-pending.png',
            'nova-attachments-confirmed.png',
            'nova-thumbnails.png',
            'nova-strip-edge.png',
            'nova.png',
        ]);
        return {
            messages,
            electron: {
                minimumWindow: { width: 1100, firstTileClipped },
                messageID: electronId,
                attachments: electronStored,
                pendingFilenames: filenames(electronFiles),
                viewedFilenames,
            },
            novaSent,
            novaRestored,
        };
    })
);

async function sendInElectron(
    page: Page,
    output: string,
    text: string,
    files: Files,
    fixture: Fixture
) {
    const chat = page.getByRole('region', { name: 'all' });
    await chat.getByRole('textbox', { name: 'Message all' }).fill(text);
    const chooser = page.waitForEvent('filechooser');
    await chat.getByLabel('Add attachments', { exact: true }).click();
    await (await chooser).setFiles(files.map((file) => file.path));
    for (const file of files) {
        await expect(
            chat.getByRole('button', { exact: true, name: 'Remove ' + file.filename })
        ).toBeVisible();
    }
    const draftImages = chat.locator('.prompt-input img');
    const images = files.filter((file) => file.mediaType === 'image/png');
    await expect(draftImages).toHaveCount(images.length);
    for (const [index, file] of images.entries()) {
        await expectDecodedImage(draftImages.nth(index), file.width);
    }
    const upload = Promise.withResolvers<void>();
    const pattern = '**/attachments/**';
    const hold = async (route: Route) => {
        if (route.request().method() === 'PUT') {
            await upload.promise;
        }
        await route.continue();
    };
    const pending = chat.locator('[data-slot="pending-chat-message"]').filter({ hasText: text });
    await page.route(pattern, hold);
    try {
        await chat.getByRole('button', { exact: true, name: 'Send' }).click();
        await expectTiles(pending, files);
        expect(readChatMarkers(fixture, [text])).toEqual([]);
        await page.screenshot({ path: join(output, 'electron-attachments-pending.png') });
    } finally {
        upload.resolve();
    }
    await expect(pending).toHaveCount(0, { timeout: 15_000 });
    await page.unroute(pattern, hold);
}

async function expectTiles(row: Locator, [first, second, ...documents]: Files) {
    for (const file of documents) {
        await expect(row.getByTitle(file.filename, { exact: true })).toBeVisible();
    }
    const files = [first, second];
    const buttons = row.getByRole('button', { name: /^Open .*\.png$/u });
    await expect(buttons).toHaveCount(files.length);
    await expect
        .poll(() =>
            buttons.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')))
        )
        .toEqual(files.map((file) => 'Open ' + file.filename));
    for (const { filename, width } of files) {
        const image = row
            .getByRole('button', { exact: true, name: 'Open ' + filename })
            .locator('img');
        await expectDecodedImage(image, width);
    }
}

async function viewImages(page: Page, row: Locator, [first, second, document]: Files) {
    const tile = row.getByRole('button', { name: 'Download ' + document.filename, exact: true });
    await tile.click({ button: 'right' });
    const download = page.getByRole('menuitem', { name: 'Download', exact: true });
    await expect(download).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(download).toBeHidden();
    await row.getByRole('button', { exact: true, name: 'Open ' + first.filename }).click();
    const viewer = page.getByRole('dialog');
    const previous = viewer.getByRole('button', { exact: true, name: 'Previous image' });
    const next = viewer.getByRole('button', { exact: true, name: 'Next image' });
    await expect(viewer).toHaveAccessibleName(first.filename);
    await expectDecodedImage(viewer.locator('img'), first.width);
    await expect(previous).toHaveAttribute('aria-disabled', 'true');
    const zoom = viewer.getByRole('button', { name: 'Zoom in', exact: true });
    await expect(viewer.getByText('100%', { exact: true })).toBeVisible();
    await zoom.click();
    await expect(viewer.getByText('150%', { exact: true })).toBeVisible();
    await viewer.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(viewer.getByText('100%', { exact: true })).toBeVisible();
    await zoom.click();
    await next.click();
    await expect(viewer).toHaveAccessibleName(second.filename);
    await expectDecodedImage(viewer.locator('img'), second.width);
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(viewer.getByText('100%', { exact: true })).toBeVisible();
    await expect
        .poll(() => viewer.locator('img').evaluate((node) => node.clientWidth))
        .toBe(second.width);
    return [first.filename, second.filename];
}

async function expectDecodedImage(image: Locator, width: number) {
    await expect(image).toBeVisible();
    await expect
        .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBe(width);
}
