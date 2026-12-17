import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface ReplyObservation {
    messageID: string;
    parentID: string;
}

parity('chat.replies', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const markers = chatMarkers();
        const parentText = 'Reply parent ' + randomUUID();
        const { id: parentID } = await fixture.send(parentText);
        await appendHistory(fixture.send, 12);
        const novaSent = await novaChat<ReplyObservation>(run, 'reply-send', markers, {
            parentID,
            parentText,
            replyText: markers.nova,
        });
        expect(novaSent.parentID).toBe(parentID);
        await fixture.send('Between the two replies ' + randomUUID());

        await openChannel(page, 'all');
        const parentRow = messageRow(page, parentID);
        const parentBubble = parentRow.getByText(parentText, { exact: true });
        const parentTurn = page
            .locator('[data-slot="message-scroller-item"]')
            .filter({ has: parentRow });
        const composer = page.getByRole('textbox', { name: 'Message all' });
        await parentBubble.hover();
        await parentTurn.getByRole('button', { exact: true, name: 'Reply' }).click();
        await expect(page.locator('[data-inline-reply-reference]')).toHaveAttribute(
            'title',
            parentText
        );
        await composer.fill(markers.electron);
        await page.getByRole('button', { exact: true, name: 'Send' }).click();
        const contents = [parentText, markers.nova, markers.electron];
        const read = () => readChatMarkers(fixture, contents);
        await expect.poll(() => read().map((row) => row.content)).toEqual(contents);
        const rows = read();
        const [, novaRow, electronRow] = rows;
        const novaID = novaRow?.id ?? '';
        const electronID = electronRow?.id ?? '';
        expect(novaSent.messageID).toBe(novaID);
        expect(rows).toEqual([
            expect.objectContaining({
                id: parentID,
                authorId: fixture.peerId,
                content: parentText,
                parentId: null,
                rootId: parentID,
            }),
            expect.objectContaining({
                id: novaID,
                authorId: fixture.owner,
                content: markers.nova,
                parentId: parentID,
                rootId: parentID,
            }),
            expect.objectContaining({
                id: electronID,
                authorId: fixture.owner,
                content: markers.electron,
                parentId: parentID,
                rootId: parentID,
            }),
        ]);
        expect(
            rows.every(
                ({ chatId, serverId }) => chatId === fixture.chatId && serverId === fixture.serverId
            )
        ).toBe(true);

        const reply = messageRow(page, electronID);
        const quote = page
            .locator('.chat-transcript-turn')
            .filter({ has: reply })
            .locator('[data-inline-reply-preview]');
        await expect(quote).toContainText(parentText);
        await expect(reply).toBeInViewport();
        await page.screenshot({ path: join(run.output, 'electron-reply-send.png') });

        await appendHistory(fixture.send, 40);
        const latest = await fixture.client.chat.messages.query({
            chatId: fixture.chatId,
            serverId: fixture.serverId,
            limit: 50,
        });
        const ids = latest.messages.map((message) => message.id);
        expect(ids).not.toContain(parentID);
        expect(ids).toEqual(expect.arrayContaining([novaID, electronID]));
        const restored = await novaChat(run, 'reply-restore', markers, {
            parentID,
            parentText,
            replyID: novaID,
            replyText: markers.nova,
            otherReplyID: electronID,
            otherReplyText: markers.electron,
        });
        expect(restored).toEqual({
            messageID: novaID,
            parentID,
            parentInitiallyAbsent: true,
            parentVisible: true,
        });

        await page.reload();
        await openChannel(page, 'all');
        await expect(messageRow(page, novaID)).toContainText(markers.nova);
        await expect(reply).toContainText(markers.electron);
        await expect(quote).toContainText(parentText);
        await quote.scrollIntoViewIfNeeded();
        await expect(quote).toBeInViewport();
        await expect(parentRow).toHaveCount(0);
        await quote.click();
        await expect(parentBubble).toBeInViewport({ ratio: 1 });
        expect(read()).toEqual(rows);
        await verifyNovaCaptures(app, run.output, ['nova-reply-send.png', 'nova.png']);
        return {
            chatId: fixture.chatId,
            rows,
            pageLimit: 50,
            latestMessageIds: ids,
            novaSent,
            novaRestored: restored,
            electron: {
                messageID: electronID,
                parentID,
                parentInitiallyAbsent: true,
                parentVisible: true,
            },
        };
    })
);

async function appendHistory(send: (text: string) => Promise<unknown>, count: number) {
    const marker = randomUUID();
    for (let offset = 0; offset < count; offset += 4) {
        const texts = Array.from(
            { length: Math.min(4, count - offset) },
            (_, index) => `History ${offset + index + 1} ${marker}`
        );
        await Promise.all(texts.map((text) => send(text)));
    }
}
