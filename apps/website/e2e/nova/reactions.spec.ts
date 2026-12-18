import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface Reaction {
    emoji: string;
    actorIDs: string[];
}

interface Sticker {
    label: string;
    checked: boolean;
}

parity('chat.reactions', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const { chatId, client, owner, peerId, serverId } = fixture;
        const content = 'Reaction target ' + randomUUID();
        const { id: messageID } = await fixture.send(content);
        const input = { chatId, messageId: messageID, serverId };
        const emoji = '👍';
        const secondEmoji = '🎉';
        for (const pick of [emoji, secondEmoji]) {
            await client.chat.react.mutate({ emoji: pick, messageId: messageID, serverId });
        }
        const before: Reaction[] = [
            { emoji, actorIDs: [peerId] },
            { emoji: secondEmoji, actorIDs: [peerId] },
        ];
        const added: Reaction[] = [
            { emoji, actorIDs: [peerId, owner] },
            { emoji: secondEmoji, actorIDs: [peerId] },
        ];
        const fellow = emoji + ' from Grace Hopper';
        const own = emoji + ' from You';
        const second = { label: secondEmoji + ' from Grace Hopper', checked: false };
        const beforeStickers = [{ label: fellow, checked: false }, second];
        const addedStickers = [
            { label: fellow, checked: true },
            { label: own, checked: true },
            second,
        ];
        const read = async () => {
            const entity = await client.chat.message.query(input);
            return entity?.message.reactions.map(({ emoji: symbol, actors }) => ({
                emoji: symbol,
                actorIDs: actors.map(({ id, kind }) => {
                    expect(kind).toBe('human');
                    return id;
                }),
            }));
        };
        const markers = chatMarkers();
        const request = { content, emoji, messageID, peerID: peerId, viewerID: owner };
        expect(await read()).toEqual(before);
        const novaAdded = await novaChat(run, 'reactions', markers, request);
        expect(novaAdded).toEqual({
            messageID,
            reactions: added,
            beforeStickers,
            stickers: addedStickers,
            keyboardPicker: true,
        });
        expect(await read()).toEqual(added);
        const novaRestored = await novaChat(run, 'reaction-restore', markers, request);
        expect(novaRestored).toEqual({
            messageID,
            before: added,
            after: before,
            beforeStickers: addedStickers,
            stickers: beforeStickers,
            focusRestored: true,
        });
        expect(await read()).toEqual(before);
        const novaRemoved = await novaChat(run, 'reaction-removed', markers, request);
        expect(novaRemoved).toEqual({ messageID, reactions: before, stickers: beforeStickers });

        await openChannel(page, 'all');
        const row = messageRow(page, messageID);
        const bubble = row.getByText(content, { exact: true });
        await expect(bubble).toBeInViewport({ timeout: 15_000 });
        await expectStickers(row, beforeStickers);
        await bubble.click({ button: 'right' });
        const pickerTrigger = page
            .getByRole('toolbar', { name: 'Add reaction' })
            .getByRole('button', { exact: true, name: 'Add reaction' });
        await pickerTrigger.focus();
        await pickerTrigger.press('Enter');
        const choice = page.getByRole('listbox').locator('[data-key="👍"]');
        await expect(choice).toBeVisible();
        await choice.click();
        await expect.poll(read).toEqual(added);
        await expectStickers(row, addedStickers);

        await page.reload();
        await openChannel(page, 'all');
        await expectStickers(row, addedStickers);
        await page.screenshot({ path: join(run.output, 'electron-reactions.png') });
        await row.getByRole('button', { exact: true, name: own, pressed: true }).click();
        await expect.poll(read).toEqual(before);
        await page.reload();
        await openChannel(page, 'all');
        await expect(bubble).toBeInViewport({ timeout: 15_000 });
        await expectStickers(row, beforeStickers);
        const rows = readChatMarkers(fixture, [content, markers.electron, markers.nova]);
        expect(rows).toEqual([
            expect.objectContaining({ id: messageID, authorId: peerId, chatId, content, serverId }),
        ]);
        await verifyNovaCaptures(app, run.output, [
            'nova-picker.png',
            'nova-stamp.png',
            'nova-impact.png',
            'nova-reactions.png',
            'nova-removed.png',
            'nova.png',
        ]);
        return {
            messageID,
            peerId,
            owner,
            rows,
            novaAdded,
            novaRestored,
            novaRemoved,
            electron: { added, afterReloadAndRemove: before, stickers: await stickers(row) },
        };
    })
);

function stickers(row: Locator) {
    return row.locator('.reaction-sticker').evaluateAll((buttons) =>
        buttons.map((button) => {
            const pressed = button.getAttribute('aria-pressed');
            return {
                label: button.getAttribute('aria-label'),
                checked: pressed === 'true' ? true : pressed === 'false' ? false : null,
            };
        })
    );
}

async function expectStickers(row: Locator, expected: Sticker[]) {
    await expect.poll(() => stickers(row), { timeout: 15_000 }).toEqual(expected);
    for (const { label, checked } of expected) {
        await expect(
            row.getByRole('button', { exact: true, name: label, pressed: checked })
        ).toBeInViewport();
    }
}
