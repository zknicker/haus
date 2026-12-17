import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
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
import { referenceCorner } from './gallery-corners.ts';
import { parity, setupPeer } from './journey.ts';

interface ReplyObservation {
    messageID: string;
    parentID: string;
    selectionPreserved: boolean;
    keyboardReply: boolean;
    copiedLink: string;
    cancelRadius: number;
    cancelRound: boolean;
}

parity('chat.replies', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const markers = chatMarkers();
        const linkLabel = 'Link for selection';
        const linkURL = 'https://example.invalid/link?item=reply#preview';
        const { id: linkID } = await fixture.send(`[${linkLabel}](${linkURL})`);
        const parentText = 'Reply parent ' + randomUUID();
        const { id: parentID } = await fixture.send(parentText);
        await appendHistory(fixture.send, 12);
        const novaSent = await novaChat<ReplyObservation>(run, 'reply-send', markers, {
            parentID,
            parentText,
            linkID,
            linkLabel,
            linkURL,
            replyText: markers.nova,
        });
        expect(novaSent).toMatchObject({
            parentID,
            selectionPreserved: true,
            keyboardReply: true,
            copiedLink: linkURL,
        });
        await fixture.send('Between the two replies ' + randomUUID());

        await openChannel(page, 'all');
        const linkedText = messageRow(page, linkID).getByRole('link', { name: linkLabel });
        await linkedText.click({ button: 'right' });
        await expect(page.getByRole('menuitem', { name: 'Copy link' })).toBeVisible();
        await page.keyboard.press('Escape');
        const parentRow = messageRow(page, parentID);
        const parentBubble = parentRow.getByText(parentText, { exact: true });
        const parentTurn = page
            .locator('[data-slot="message-scroller-item"]')
            .filter({ has: parentRow });
        const composer = page.getByRole('textbox', { name: 'Message all' });
        await parentBubble.hover();
        const replyAction = parentTurn.getByRole('button', { exact: true, name: 'Reply' });
        await replyAction.focus();
        await replyAction.press('Enter');
        await expect(composer).toBeFocused();
        await expect(page.locator('[data-inline-reply-reference]')).toHaveAttribute(
            'title',
            parentText
        );
        const replyReference = page.locator('[data-inline-reply-reference]');
        const cancel = replyReference.getByRole('button', { name: 'Cancel reply' });
        await expect(cancel).toBeVisible();
        const corner = await referenceCorner('cancel', cancel);
        expect(corner.cancelCornerExponent).toBe(1.5);
        expect(novaSent.cancelRound).toBe(false);
        expect(novaSent.cancelRadius).toBeCloseTo(corner.cancelCornerRadius, 2);
        await composer.fill(markers.electron);
        const replyInput = page.locator('.prompt-input__shell').filter({ has: composer });
        await expect(replyInput).toHaveCSS('border-top-left-radius', '0px');
        await expect(replyInput).toHaveCSS('border-bottom-left-radius', '27px');
        await page.screenshot({ path: join(run.output, 'electron-reply-draft.png') });
        writeFileSync(
            join(run.output, 'reply-boxes.json'),
            JSON.stringify({
                header: await replyReference.boundingBox(),
                cancel: await cancel.boundingBox(),
                shell: await replyInput.boundingBox(),
            })
        );
        await cancel.click();
        await expect(replyReference).toHaveCount(0);
        await expect(composer).toHaveText(markers.electron);
        await parentBubble.hover();
        await replyAction.click();
        await expect(composer).toBeFocused();
        await expect(replyReference).toHaveAttribute('title', parentText);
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
                ...corner,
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
