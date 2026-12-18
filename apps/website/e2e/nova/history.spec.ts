import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    readChatMarkers,
    sqlString,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { nova, parity, setupPeer } from './journey.ts';

const anchorIndex = 75;
const anchorID = `msg_nova_history_0${anchorIndex}`;
const olderID = 'msg_nova_history_068';
const selectedText = 'Field notes';
const code = 'let title = "*Haus*"\nprint(title)';

parity('chat.history', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const link = `http://127.0.0.1:${run.port}/guide`;
        seedHistory(fixture, link);
        const markers = chatMarkers();
        const compose = (name: string) =>
            [name, 'First line', 'Second line', 'Third line', 'Fourth line'].join('\n');
        const novaText = compose(markers.nova);
        const electronText = compose(markers.electron);
        const incoming = `${markers.nova} peer while reading`;
        const following = `${markers.nova} peer while following`;
        const duringPicker = `${markers.nova} peer while choosing a reaction`;
        writeFileSync(
            join(run.output, 'history-input.json'),
            JSON.stringify({
                anchorID,
                olderID,
                selectedText,
                code,
                link,
                incoming,
                following,
                duringPicker,
                outgoing: novaText,
            })
        );
        const controller = new AbortController();
        try {
            await Promise.all([
                nova(run, 'history', markers.electron, markers.nova, controller.signal),
                (async () => {
                    await waitForFile('nova-history-reading');
                    await fixture.send(incoming);
                    await waitForFile('nova-history-following');
                    await fixture.send(following);
                    await waitForFile('nova-history-picker');
                    await fixture.send(duringPicker);
                })(),
            ]);
        } finally {
            controller.abort();
        }
        const native = JSON.parse(readFileSync(join(run.output, 'history.json'), 'utf8')) as {
            anchorID: string;
            olderID: string;
            messageID: string;
            selectedText: string;
            copiedText: string;
            displacement: number;
            composerGrowth: number;
        };
        expect(native).toMatchObject({ anchorID, olderID, selectedText, copiedText: selectedText });
        expect(Math.abs(native.displacement)).toBeLessThanOrEqual(1);
        expect(native.composerGrowth).toBeGreaterThanOrEqual(12);

        const viewport = page
            .locator('[data-slot="message-scroller-viewport"]')
            .filter({ visible: true });
        const anchor = messageRow(page, anchorID);
        const older = messageRow(page, olderID);
        const latest = await fixture.client.chat.messages.query({
            chatId: fixture.chatId,
            limit: 50,
            serverId: fixture.serverId,
        });
        const latestIDs = latest.messages.map((message) => message.id);
        expect(latestIDs).toContain(anchorID);
        expect(latestIDs).not.toContain(olderID);
        const history = await pageEarlier(page, viewport, anchor, older, link, following);
        await page.screenshot({ path: join(run.output, 'electron-history.png') });

        const before = await top(anchor);
        const whileReading = await fixture.send(`${markers.electron} peer while reading`);
        await expect(messageRow(page, whileReading.id)).toBeAttached();
        expect(Math.abs((await top(anchor)) - before)).toBeLessThanOrEqual(1);
        await expect(messageRow(page, whileReading.id)).not.toBeInViewport();
        const composer = page.getByRole('textbox', { name: 'Message all' });
        const originalHeight = (await composer.boundingBox())?.height ?? 0;
        await composer.fill(electronText);
        const growth = async () => ((await composer.boundingBox())?.height ?? 0) - originalHeight;
        await expect.poll(growth).toBeGreaterThanOrEqual(12);
        const composerGrowth = await growth();
        expect(Math.abs((await top(anchor)) - before)).toBeLessThanOrEqual(1);
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        const read = () => readChatMarkers(fixture, [novaText, electronText]);
        await expect.poll(() => read().map((row) => row.content)).toEqual([novaText, electronText]);
        const rows = read();
        const electronID = rows[1]?.id ?? '';
        await expect(messageRow(page, electronID)).toBeInViewport();
        await expect.poll(() => distanceFromEnd(viewport)).toBeLessThanOrEqual(8);
        const whileFollowing = await fixture.send(`${markers.electron} peer while following`);
        await expect(messageRow(page, whileFollowing.id)).toBeInViewport();
        await expect.poll(() => distanceFromEnd(viewport)).toBeLessThanOrEqual(8);
        expect(read()).toEqual(rows);
        expect(rows[0]?.id).toBe(native.messageID);
        expect(
            rows.every(
                (row) =>
                    row.authorId === fixture.owner &&
                    row.chatId === fixture.chatId &&
                    row.serverId === fixture.serverId
            )
        ).toBe(true);
        await verifyNovaCaptures(app, run.output, ['nova-history.png', 'nova.png']);
        return {
            rows,
            native,
            electron: {
                messageID: electronID,
                anchorID,
                olderID,
                selectedText,
                composerGrowth,
                ...history,
            },
        };

        async function waitForFile(name: string) {
            await expect
                .poll(() => existsSync(join(run.output, name)), { timeout: 20_000 })
                .toBe(true);
            controller.signal.throwIfAborted();
        }
    })
);

async function pageEarlier(
    page: Page,
    viewport: Locator,
    anchor: Locator,
    older: Locator,
    link: string,
    following: string
) {
    const release = Promise.withResolvers<void>();
    const routePattern = '**/trpc/*chat.messages*';
    let requested = false;
    const intercept = async (route: Route) => {
        const request = route.request();
        if (
            request.url().includes('beforeSequence') ||
            request.postData()?.includes('beforeSequence')
        ) {
            requested = true;
            await release.promise;
        }
        await route.fallback();
    };
    await page.route(routePattern, intercept);
    const heading = anchor.getByRole('heading', { name: selectedText });
    const slots = viewport.locator('[data-slot="message-scroller-item"]');
    try {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await openChannel(page, 'all');
        await expect(page.getByText(following, { exact: true })).toBeInViewport();
        await expect.poll(() => distanceFromEnd(viewport)).toBeLessThanOrEqual(8);
        await expect(older).toHaveCount(0);
        await viewport.hover();
        await page.mouse.wheel(0, -680);
        await expect.poll(() => distanceFromEnd(viewport)).toBeGreaterThan(300);
        await viewport.evaluate((element) => element.scrollTo({ top: 240, behavior: 'instant' }));
        await expect
            .poll(() => viewport.evaluate((element) => element.scrollTop))
            .toBeLessThan(500);
        await expect(heading).toBeAttached();
        if ((await viewport.evaluate((element) => element.scrollTop)) > 160) {
            await page.mouse.wheel(0, -300);
        }
        await expect(heading).toBeInViewport();
        await expect(anchor.locator('ul ul > li')).toHaveText('Pack a spare');
        await expect(anchor.locator('ol[start="3"] > li')).toHaveText([
            'Check the map',
            'Record the time',
        ]);
        await expect(anchor.getByRole('link', { name: /^(Open )?Guide$/u })).toHaveAttribute(
            'href',
            link
        );
        await expect(anchor.getByRole('button', { name: 'Copy code' })).toBeAttached();
        await expect(anchor.locator('.code-block')).toContainText('let title = "*Haus*"');
        await heading.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
        });
        await expect.poll(() => requested).toBe(true);
        await expect(older).toHaveCount(0);
        const slotsBefore = await slots.count();
        const before = await top(anchor);
        release.resolve();
        await expect(older).toBeAttached();
        await expect(heading).toBeInViewport();
        const selection = await page.evaluate(() => window.getSelection()?.toString());
        expect(selection).toBe(selectedText);
        await expect
            .poll(async () => Math.abs((await top(anchor)) - before))
            .toBeLessThanOrEqual(1);
        const slotsAfter = await slots.count();
        expect(slotsAfter).toBeGreaterThan(slotsBefore);
        return { displacement: (await top(anchor)) - before, slotsBefore, slotsAfter };
    } finally {
        release.resolve();
        await page.unrouteAll({ behavior: 'wait' });
    }
}

function top(row: Locator) {
    return row.evaluate((element) => element.getBoundingClientRect().top);
}

function distanceFromEnd(viewport: Locator) {
    return viewport.evaluate(
        (element) => element.scrollHeight - element.clientHeight - element.scrollTop
    );
}

function seedHistory(fixture: Awaited<ReturnType<typeof setupPeer>>, link: string) {
    const markdown = [
        `## ${selectedText}`,
        '- Bring the **adapter**',
        '  - Pack a spare',
        '',
        '3. Check the map',
        '4. Record the time',
        '',
        '```swift',
        code,
        '```',
        '',
        `[Guide](${link})`,
    ].join('\n');
    fixture.sql(`
        insert into chat_messages
            (id, server_id, chat_id, author_user_id, content, created_at, nonce, sequence, body_kind)
        select 'msg_nova_history_' || lpad(g::text, 3, '0'), server_id, id,
            ${sqlString(fixture.peerId)}, case when g = ${anchorIndex} then ${sqlString(markdown)}
                else 'History message ' || g end,
            now() - make_interval(mins => (121 - g) * 10),
            'nova-history-' || g, last_message_sequence + g, 'text'
        from chats cross join generate_series(1, 120) g where id = ${sqlString(fixture.chatId)};
        update chats set last_message_sequence = last_message_sequence + 120
        where id = ${sqlString(fixture.chatId)}`);
}
