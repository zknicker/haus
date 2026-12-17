import { createChannelAgent } from '../support/channel-agent.ts';
import { captainsProjectId } from '../support/project.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('an Issue and a standalone Task can exist independently in a reacted channel message', async ({
    page,
}, testInfo) => {
    const slug = 'work-chat';
    const { client, server, session } = await createTestServer(page, { displayName: 'Work', slug });
    const serverId = server.id;
    const agent = await createChannelAgent({
        channelName: 'all',
        captain: 'Blippy',
        databaseUrl: session.databaseUrl,
        serverId,
        slug,
        token: session.accessToken,
    });
    const projectId = await captainsProjectId(client, serverId);
    const { issue } = await client.issue.create.mutate({
        projectId,
        serverId,
        title: 'Redesign Phasebook charts',
        state: 'backlog',
    });
    expect(issue.taskIds).toEqual([]);
    const from = await agent.send(
        'I’ll compare chart libraries for ' + issue.code + '.',
        'work-chat-origin'
    );
    await agent.startTask({ from, title: 'Compare chart libraries' });
    const issues = await client.issue.list.query({ serverId });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.taskIds).toEqual([]);
    for (const emoji of ['👍', '🎉']) {
        await client.chat.react.mutate({ serverId, messageId: from, emoji });
    }
    await page.goto('/s/' + slug + '/chats/' + agent.chatId);
    const row = page.locator('[data-message-id="' + from + '"]');
    const task = row.getByRole('button', { name: /Open task Compare chart libraries/u });
    await expect(task).toBeVisible({ timeout: 15000 });
    const pile = row.locator('.reaction-pile');
    await expect(pile).toBeVisible();
    const chip = row.getByRole('button', { name: 'Open issue ' + issue.code });
    await expect(chip).toBeVisible();
    const branch = await task.boundingBox();
    const stickers = await pile.boundingBox();
    if (!branch || !stickers) {
        throw new Error('Missing message footer');
    }
    expect(Math.abs(stickers.y - branch.y)).toBeLessThan(10);
    expect(stickers.x).toBeGreaterThan(branch.x + branch.width);
    expect(stickers.x - branch.x - branch.width).toBeLessThan(40);
    await row.screenshot({ animations: 'disabled', path: testInfo.outputPath('message.png') });
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('chat.png') });
    await task.hover();
    await expect(row.locator('[data-turn-actions] time')).toBeVisible();
    await task.click({ trial: true });
    await chip.click();
    await expect(page.getByRole('heading', { name: issue.title })).toBeVisible();
});

test('one-word messages give the Task and expanded reactions the width of the chat column', async ({
    page,
}, testInfo) => {
    const slug = 'short-task';
    const { client, server, session } = await createTestServer(page, { displayName: 'Work', slug });
    const serverId = server.id;
    const agent = await createChannelAgent({
        channelName: 'all',
        captain: 'Blippy',
        databaseUrl: session.databaseUrl,
        serverId,
        slug,
        token: session.accessToken,
    });
    const from = await agent.send('OK', 'short-origin');
    await agent.startTask({ from, title: 'Compare chart libraries for Phasebook' });
    for (const emoji of ['👍', '🎉', '💚', '🙌', '🔥', '✨']) {
        await client.chat.react.mutate({ serverId, messageId: from, emoji });
    }
    await page.goto('/s/' + slug + '/chats/' + agent.chatId);
    const row = page.locator('[data-message-id="' + from + '"]');
    const task = row.getByRole('button', { name: /Open task Compare chart libraries/u });
    await expect(task).toBeVisible({ timeout: 15000 });
    const pile = row.locator('.reaction-pile');
    await expect(pile.locator('.reaction-overflow')).toBeVisible();
    for (const width of [1200, 430]) {
        await page.setViewportSize({ width, height: 720 });
        const bubble = await row.locator('.transcript-bubble').boundingBox();
        const branch = await task.boundingBox();
        const fan = await row.locator('.reaction-row').boundingBox();
        if (!bubble || !branch || !fan) {
            throw new Error('Missing Task conversation');
        }
        expect(bubble.width).toBeLessThan(75);
        expect(Math.abs(branch.y - bubble.y - bubble.height)).toBeLessThan(6);
        if (width === 1200) {
            expect(fan.x).toBeGreaterThan(branch.x + branch.width);
            expect(Math.abs(fan.y - branch.y)).toBeLessThan(8);
        } else {
            expect(fan.y).toBeGreaterThanOrEqual(branch.y + branch.height);
        }
        await row.screenshot({
            animations: 'disabled',
            path: testInfo.outputPath('short-' + width + '.png'),
        });
        await pile.hover();
        await expect
            .poll(async () => {
                const bounds = await pile.locator('.reaction-overflow').boundingBox();
                return (
                    bounds && bounds.x > fan.x + 110 && bounds.x + bounds.width <= fan.x + fan.width
                );
            })
            .toBe(true);
        await task.click({ trial: true });
        await page.mouse.move(0, 0);
    }
});
