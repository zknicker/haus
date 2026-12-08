import type { Page } from '@playwright/test';
import { createAppTestFixture } from './app-session.ts';
import { type AppTraffic, describeTraffic } from './app-traffic.ts';
import { createClient } from './server.ts';
import { expect } from './test.ts';

async function freezeAppTime(page: Page) {
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(new Date(now + 1000));
}

async function flushOneFrame(page: Page) {
    await page.waitForTimeout(1000);
    await page.clock.runFor(20);
    await page.waitForTimeout(500);
    await page.clock.runFor(5000);
    await page.waitForTimeout(1500);
    await page.clock.resume();
}

export function recordPosts(page: Page) {
    const posts: string[][] = [];
    page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.pathname.startsWith('/trpc/')) {
            posts.push(url.pathname.slice('/trpc/'.length).split(',').map(decodeURIComponent));
        }
    });
    return posts;
}

export async function expectBurstCoalesced(
    page: Page,
    traffic: AppTraffic,
    posts: string[][],
    slug: string
) {
    const device = createClient((await createAppTestFixture()).accessToken);
    const server = await device.server.bySlug.query({ slug });
    const chatId = server.channels.find((channel) => channel.name === 'all')?.id ?? '';
    const send = (content: string, replyToMessageId?: string) =>
        device.chat.send.mutate({
            chatId,
            content,
            nonce: `${slug}-${content}`,
            serverId: server.id,
            ...(replyToMessageId ? { replyToMessageId } : {}),
        });
    const anchor = await send('Burst anchor');
    const other = await send('Burst neighbor');
    await expect(page.getByText('Burst neighbor')).toBeVisible();
    await page.clock.fastForward(5000);
    await traffic.settled();
    const mark = traffic.mark();

    await freezeAppTime(page);
    await send('Burst reply', anchor.message.id);
    await device.chat.markRead.mutate({
        chatId,
        sequence: other.message.sequence,
        serverId: server.id,
    });
    await flushOneFrame(page);
    const first = traffic.since(mark);
    expect(
        first.filter((entry) => entry.kind === 'trpc' && entry.procedure === 'chat.list').length,
        describeTraffic(first)
    ).toBeLessThanOrEqual(1);

    await traffic.settled();
    const second = traffic.mark();
    const postsBefore = posts.length;
    await freezeAppTime(page);
    for (const message of [anchor.message, other.message]) {
        await device.chat.react.mutate({ emoji: '👀', messageId: message.id, serverId: server.id });
    }
    await device.taskLabel.create.mutate({ name: 'Burst label', serverId: server.id });
    await flushOneFrame(page);
    const entries = traffic.since(second);
    const report = describeTraffic(entries);
    const reads = (procedure: string) =>
        entries.filter((entry) => entry.kind === 'trpc' && entry.procedure === procedure).length;
    expect(reads('claim.list'), report).toBe(0);
    expect(reads('taskLabel.list'), report).toBe(0);
    const entityPosts = posts.slice(postsBefore).filter((post) => post.includes('chat.message'));
    expect(entityPosts, report).toHaveLength(1);
    expect(entityPosts[0]?.filter((procedure) => procedure === 'chat.message')).toHaveLength(2);
}
