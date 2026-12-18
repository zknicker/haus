import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { serverStateFile } from '../support/server-state.ts';
import { openChannel, restartHausServer } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    sqlString,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

type Fixture = Awaited<ReturnType<typeof setupOwner>>;

interface NativeRealtime {
    chatID: string;
    sentID: string;
    draft: string;
    rows: { id: string; sequence: number; content: string }[];
    missedBeforeRestart: string[];
    observedReconnecting: boolean;
    composerFocused: boolean;
    following: boolean;
    draftSelection: number;
}

parity('chat.realtime', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const markers = chatMarkers();
        const suffix = markers.nova.slice(5).replaceAll('-', '');
        const text = (name: string) => `${markers.nova} ${name}`;
        const request = {
            project: 'live-' + suffix.slice(0, 8),
            live: text('live'),
            sent: text('sent'),
            electronSent: `${markers.electron} sent`,
            draft: text('draft'),
            after: text('after restart'),
            missed: [1, 2, 3].map((index) => text(`missed ${index}`)),
            missedIDs: [1, 2, 3].map((index) => `msg_nova_realtime_${suffix}_${index}`),
        };
        const electronDraft = `${markers.electron} draft`;
        const all = [
            request.live,
            request.sent,
            request.electronSent,
            ...request.missed,
            request.after,
        ];
        const composer = page.getByRole('textbox', { name: 'Message all' });
        const signal = (name: string) => writeFileSync(join(run.output, name), '');
        const waitFor = (name: string) =>
            expect
                .poll(() => existsSync(join(run.output, name)), {
                    timeout: 25_000,
                    intervals: [50],
                })
                .toBe(true);

        await openChannel(page, 'all');
        const generation = { before: -1, after: -1 };
        const driven = async () => {
            await waitFor('nova-realtime-ready');
            const { chat } = await fixture.client.project.create.mutate({
                name: request.project,
                serverId: fixture.serverId,
            });
            await waitFor('nova-project-listed');
            await fixture.client.chat.archiveChannel.mutate({
                chatId: chat.id,
                serverId: fixture.serverId,
            });
            await waitFor('nova-project-archived');
            await fixture.send(request.live);
            await waitFor('nova-realtime-live');
            await expect(shown(page, request.live)).toHaveCount(1);
            await expect(shown(page, request.sent)).toHaveCount(1);
            await composer.fill(request.electronSent);
            await page.getByRole('button', { name: 'Send', exact: true }).click();
            await expect(shown(page, request.electronSent)).toHaveCount(1);
            await composer.fill(electronDraft);
            await expect(composer).toBeFocused();

            insertSilently(fixture, request.missedIDs, request.missed);
            signal('realtime-missed');
            await waitFor('nova-realtime-quiet');
            for (const id of request.missedIDs) {
                await expect(messageRow(page, id)).toHaveCount(0);
            }
            generation.before = (
                JSON.parse(readFileSync(serverStateFile(), 'utf8')) as { generation: number }
            ).generation;
            const restarted = await restartHausServer();
            generation.after = restarted.generation;

            for (const id of request.missedIDs) {
                await expect(messageRow(page, id)).toHaveCount(1, { timeout: 30_000 });
            }
            await expect(shown(page, request.after)).toHaveCount(0);
            await waitFor('nova-realtime-recovered');
            await fixture.send(request.after);
        };
        const [native] = await Promise.all([
            novaChat<NativeRealtime>(run, 'realtime', markers, request),
            driven(),
        ]);

        await expect
            .poll(() => readChatMarkers(fixture, all).map((row) => row.content))
            .toEqual(all);
        const rows = readChatMarkers(fixture, all);
        const ids = rows.map((row) => row.id);
        expect(ids.slice(3, 6)).toEqual(request.missedIDs);
        expect(rows.map((row) => row.authorId)).toEqual(
            all.map((content) =>
                content === request.sent || content === request.electronSent
                    ? fixture.owner
                    : fixture.peerId
            )
        );
        expect(rows.every((row) => row.chatId === fixture.chatId)).toBe(true);

        for (const content of all) {
            await expect(shown(page, content)).toHaveCount(1, { timeout: 15_000 });
        }
        const order = await page
            .locator('[data-slot="context-menu-trigger"][data-message-id]')
            .filter({ visible: true })
            .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-message-id')));
        expect(order.filter((id) => id !== null && ids.includes(id))).toEqual(ids);
        await expect(composer).toHaveText(electronDraft);
        await expect(composer).toBeFocused();

        expect(native).toMatchObject({
            chatID: fixture.chatId,
            sentID: ids[1],
            draft: request.draft,
            missedBeforeRestart: [],
            observedReconnecting: true,
            composerFocused: true,
            following: true,
            draftSelection: request.draft.length,
        });
        expect(native.rows).toEqual(
            rows.map(({ id, sequence, content }) => ({ id, sequence, content }))
        );
        expect(generation.after).toBeGreaterThan(generation.before);
        await verifyNovaCaptures(app, run.output, ['nova-reconnecting.png', 'nova.png']);
        return {
            rows,
            native,
            serverGeneration: generation.after,
            electron: { messageIDs: ids, draft: electronDraft, composerFocused: true },
        };
    })
);

function shown(page: Page, content: string) {
    return page.getByText(content, { exact: true }).filter({ visible: true });
}

function insertSilently(fixture: Fixture, ids: string[], contents: string[]) {
    const chat = sqlString(fixture.chatId);
    fixture.sql(
        ids
            .map(
                (id, index) => `
            insert into chat_messages
                (id, server_id, chat_id, author_user_id, content, created_at, nonce, sequence, body_kind)
            select ${sqlString(id)}, server_id, id, ${sqlString(fixture.peerId)},
                ${sqlString(contents[index] ?? '')}, now(), ${sqlString(id)},
                last_message_sequence + 1, 'text'
            from chats where id = ${chat};
            update chats set last_message_sequence = last_message_sequence + 1 where id = ${chat};`
            )
            .join('\n')
    );
}
