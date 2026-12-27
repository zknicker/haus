import type { Page } from '@playwright/test';
import { createChannelAgent } from '../support/channel-agent.ts';
import { installDesktopBrowserStub, openDesktopWindow } from '../support/desktop-browser-stub.ts';
import { installRenderBudget } from '../support/render-budget.ts';
import { readRenders } from '../support/render-counter.ts';
import { captainRow, createClient, createTestServer, openChannel } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('web: idle, realtime messages, a warm switch, and opening a Captain stay within budget', async ({
    page,
}, testInfo) => {
    test.setTimeout(180_000);
    const budget = await installRenderBudget(page, testInfo, 'web');
    const app = await openKeptChannels(page, 'render-budget-web');

    await budget.measure('idle-30s', async () => {
        await page.clock.fastForward(30_000);
    });
    await budget.measure('message-in-kept-chat', async () => {
        await app.agent.send('An Agent note in a kept channel', 'render-budget-kept');
        await realtimeDelivery(page);
    });
    await budget.measure('message-in-open-chat', async () => {
        await app.sendAsPeerDevice('design', 'A note in the open channel');
        await expect(visibleSurface(page).getByText('A note in the open channel')).toBeVisible();
    });
    await budget.measure('warm-channel-switch', async () => {
        await openChannel(page, 'ops');
        await expect(composer(page, 'ops')).toBeVisible();
    });
    const switchRenders = await readRenders(page);
    expect(switchRenders.byName.ServerUpdateStream ?? 0).toBe(0);
    expect(switchRenders.byName.MemberUpdateStream ?? 0).toBe(0);
    await budget.measure('open-captain', async () => {
        await captainRow(page, 'Orbit').click({ button: 'right' });
        await page.getByRole('menuitem', { exact: true, name: 'Open chat' }).click();
        await expect(
            page.getByRole('heading', { level: 1, name: 'Orbit', exact: true })
        ).toBeVisible();
        await expect(
            page
                .getByRole('complementary', { name: 'Captain panel' })
                .getByRole('grid', { name: 'Setup' })
        ).toBeVisible();
    });

    await openChannel(page, 'all');
    await expect(composer(page, 'all')).toBeVisible();
    const tails = trackTailReads(page);
    await budget.measure('agent-burst-in-open-chat', async () => {
        for (let index = 0; index < 30; index += 1) {
            await app.agent.send(`Burst line ${index}`, `render-budget-burst-${index}`);
        }
        await expect(visibleSurface(page).getByText('Burst line 29')).toBeVisible();
    });
    expect(tails.maxInFlight(), 'tail reads of one list never overlap').toBeLessThanOrEqual(1);
    await budget.measure('reaction-burst-one-message', async () => {
        for (const emoji of ['👍', '🎉', '👀', '🙏']) {
            await app.reactAsPeerDevice('Burst line 29', emoji);
        }
        await expect(
            visibleSurface(page)
                .locator('[data-message-id]')
                .filter({ hasText: 'Burst line 29' })
                .last()
        ).toContainText('🙏');
    });
});

test('web Capy shell: idle, realtime messages, and a warm switch stay within the web budgets', async ({
    page,
}, testInfo) => {
    test.setTimeout(180_000);
    const budget = await installRenderBudget(page, testInfo, 'web');
    const app = await openKeptChannels(page, 'render-budget-capy', { capyShell: true });
    await expect(captainRow(page, 'Orbit')).toBeVisible();

    await budget.measure('idle-30s', async () => {
        await page.clock.fastForward(30_000);
    });
    await budget.measure('message-in-kept-chat', async () => {
        await app.agent.send('An Agent note in a kept channel', 'render-budget-capy-kept');
        await realtimeDelivery(page);
    });
    await budget.measure('message-in-open-chat', async () => {
        await app.sendAsPeerDevice('design', 'A note in the open channel');
        await expect(visibleSurface(page).getByText('A note in the open channel')).toBeVisible();
    });
    await budget.measure('warm-channel-switch', async () => {
        await openChannel(page, 'ops');
        await expect(composer(page, 'ops')).toBeVisible();
    });
});

test('desktop: a warm chat switch and messages in a hidden chat stay within budget', async ({
    page,
}, testInfo) => {
    test.setTimeout(180_000);
    const budget = await installRenderBudget(page, testInfo, 'desktop');
    await installDesktopBrowserStub(page);
    const app = await openKeptChannels(page, 'render-budget-desktop', { desktop: true });

    await budget.measure('warm-chat-switch', async () => {
        await openChannel(page, 'all');
        await expect(composer(page, 'all')).toBeVisible();
    });
    await budget.measure('message-in-hidden-chat', async () => {
        await app.sendAsPeerDevice('design', 'A note for the hidden chat');
        await realtimeDelivery(page);
    });
    await openChannel(page, 'design');
    await expect(composer(page, 'design')).toBeVisible();
    await budget.measure('agent-burst-in-hidden-chat', async () => {
        for (let index = 0; index < 30; index += 1) {
            await app.agent.send(`Hidden burst ${index}`, `render-budget-hidden-${index}`);
        }
        await realtimeDelivery(page);
    });
});

function trackTailReads(page: Page) {
    let inFlight = 0;
    let max = 0;
    const isTail = (request: import('@playwright/test').Request) =>
        request.url().includes('chat.messages') &&
        (request.postData() ?? '').includes('afterSequence');
    page.on('request', (request) => {
        if (isTail(request)) {
            inFlight += 1;
            max = Math.max(max, inFlight);
        }
    });
    for (const event of ['requestfinished', 'requestfailed'] as const) {
        page.on(event, (request) => {
            if (isTail(request)) {
                inFlight -= 1;
            }
        });
    }
    return { maxInFlight: () => max };
}

async function openKeptChannels(
    page: Page,
    slug: string,
    options: { capyShell?: boolean; desktop?: boolean } = {}
) {
    await page.clock.install();
    if (options.capyShell) {
        await page.addInitScript(() => window.localStorage.setItem('haus.capy-shell', 'on'));
    }
    const { client, server, session } = await createTestServer(page, { displayName: slug, slug });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const channelIds: Record<string, string> = { all: agent.chatId };
    for (const name of ['design', 'ops']) {
        const { chat } = await client.chat.createChannel.mutate({
            agentIds: [agent.agentId],
            name,
            serverId: server.id,
        });
        channelIds[name] = chat.id;
    }
    const device = createClient(session.accessToken);
    const sendAsPeerDevice = (channel: string, content: string) =>
        device.chat.send.mutate({
            chatId: channelIds[channel] as string,
            content,
            nonce: `render-budget-${channel}-${content.length}-${Date.now()}`,
            serverId: server.id,
        });
    for (const [channel, chatId] of Object.entries(channelIds)) {
        for (let index = 0; index < 12; index += 1) {
            const content = `History ${index} in ${channel}: a line long enough to wrap once on a laptop.`;
            if (channel === 'all') {
                await agent.send(content, `render-budget-history-all-${index}`);
                continue;
            }
            await device.chat.send.mutate({
                chatId,
                content,
                nonce: `render-budget-history-${channel}-${index}`,
                serverId: server.id,
            });
        }
    }
    if (options.desktop) {
        await openDesktopWindow(page, `/s/${slug}`);
    } else {
        await page.reload();
    }
    for (const channel of ['all', 'ops', 'design']) {
        await openChannel(page, channel);
        await expect(composer(page, channel)).toBeVisible();
        await expect(visibleSurface(page).getByText(`History 11 in ${channel}`)).toBeVisible();
    }
    const reactAsPeerDevice = async (content: string, emoji: string) => {
        const page = await device.chat.messages.query({
            chatId: agent.chatId,
            serverId: server.id,
        });
        const message = page.messages.find((candidate) => candidate.content === content);
        if (!message) {
            throw new Error(`No message "${content}" to react to.`);
        }
        await device.chat.react.mutate({ emoji, messageId: message.id, serverId: server.id });
    };
    return { agent, reactAsPeerDevice, sendAsPeerDevice };
}

function realtimeDelivery(page: Page) {
    return page.waitForTimeout(1000);
}

function composer(page: Page, channel: string) {
    return page.getByRole('textbox', { name: `Message ${channel}` });
}

function visibleSurface(page: Page) {
    return page.locator('[data-slot="chat-surface"]').filter({ visible: true });
}
