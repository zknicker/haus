import type { Locator, Page } from '@playwright/test';
import { createChannelAgent } from './channel-agent.ts';
import {
    desktopPane,
    installDesktopBrowserStub,
    openDesktopWindow,
} from './desktop-browser-stub.ts';
import { createProjectWithAgents } from './project.ts';
import { createClient, createTestServer, openChannel } from './server.ts';
import { expect } from './test.ts';

export async function createRealtimeScene(page: Page, slug: string) {
    await installDesktopBrowserStub(page);
    const { client, server, session } = await createTestServer(page, {
        displayName: `Realtime ${slug}`,
        slug,
    });
    const orbit = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const product = await createProjectWithAgents(client, {
        agentIds: [orbit.agentId],
        name: 'product',
        serverId: server.id,
    });
    const anchor = await client.chat.send.mutate({
        chatId: product.id,
        content: 'Product anchor for inline replies',
        nonce: `${slug}-anchor`,
        serverId: server.id,
    });
    const started = await orbit.startTask({
        from: anchor.message.id,
        target: '#product',
        title: 'Rebuild the search index',
    });
    const task = await client.task.get.query({ serverId: server.id, shortId: started.shortId });
    const work = { chatId: product.id, taskId: task.id };

    await openDesktopWindow(page, `/s/${slug}`);
    await showChat(page, 'product');
    await expect(visibleSurface(page).getByText('Product anchor for inline replies')).toBeVisible();
    await visibleSurface(page)
        .getByRole('button', { name: /^Open task Rebuild the search index,/u })
        .click({ modifiers: ['ControlOrMeta'] });
    await expect(composer(taskPane(page), 'Rebuild the search index')).toBeVisible();
    await showChat(page, 'all');

    const device = createClient(session.accessToken);
    const changes = {
        agentReply: (content: string, nonce: string) => orbit.send(content, nonce, '#product'),
        allReply: (content: string, nonce: string) =>
            device.chat.send.mutate({ chatId: orbit.chatId, content, nonce, serverId: server.id }),
        inlineReply: (content: string, nonce: string) =>
            device.chat.send.mutate({
                chatId: work.chatId,
                content,
                nonce,
                replyToMessageId: anchor.message.id,
                serverId: server.id,
            }),
        taskRename: async (title: string) => {
            const current = await device.task.get.query({
                serverId: server.id,
                taskId: work.taskId,
            });
            await device.task.update.mutate({
                expectedVersion: current.version,
                patch: { title },
                serverId: server.id,
                taskId: work.taskId,
            });
        },
    };

    return {
        anchorId: anchor.message.id,
        changes,
        client,
        homedAgentIds: [orbit.agentId],
        server,
        session,
        work,
    };
}

export async function showChat(page: Page, channel: string) {
    await openChannel(page, channel);
    await expect(composer(page, channel)).toBeVisible();
}

function composer(within: Page | Locator, chat: string) {
    return within.getByRole('textbox', { name: `Message ${chat}` });
}

function taskPane(page: Page) {
    return desktopPane(page, 'secondary');
}

export function visibleSurface(page: Page) {
    return page.locator('[data-slot="chat-surface"]').filter({ visible: true });
}

export async function expectConverged(
    page: Page,
    scene: Awaited<ReturnType<typeof createRealtimeScene>>,
    expected: { allReply: string; inlineReply: string; taskTitle: string }
) {
    await expect(visibleSurface(page).getByText(expected.allReply)).toBeVisible({
        timeout: 15_000,
    });
    await showChat(page, 'product');
    await expect(visibleSurface(page).getByText(expected.inlineReply, { exact: true })).toBeVisible(
        {
            timeout: 15_000,
        }
    );
    await expect(composer(taskPane(page), expected.taskTitle)).toBeVisible({ timeout: 15_000 });
}
