import type { Page, Route } from '@playwright/test';
import { sendDesktopEvent } from './desktop-browser-stub.ts';
import { captainsProjectId } from './project.ts';
import type { RealtimeProxy } from './realtime-proxy.ts';
import { type createRealtimeScene, showChat, visibleSurface } from './realtime-scene.ts';
import { expect } from './test.ts';

type Scene = Awaited<ReturnType<typeof createRealtimeScene>>;

export async function expectStaleEntityReadLoses(page: Page, scene: Scene) {
    const messageId = scene.anchorId;
    let held: Route | null = null;
    await page.route('**/trpc/**', async (route) => {
        const procedures = new URL(route.request().url()).pathname
            .slice('/trpc/'.length)
            .split(',');
        const readsAnchor =
            procedures.includes('chat.message') &&
            (route.request().postData() ?? '').includes(messageId);
        if (readsAnchor && held === null) {
            held = route;
            return;
        }
        await route.continue();
    });
    await showChat(page, 'product');
    const react = (emoji: string, remove = false) =>
        scene.client.chat.react.mutate({ emoji, messageId, remove, serverId: scene.server.id });

    await react('👍');
    await expect.poll(() => held !== null, { timeout: 15_000 }).toBe(true);
    await react('🎉');
    const row = visibleSurface(page).locator(`[data-message-id="${messageId}"]`);
    await expect(row.locator('.reaction-pile')).toContainText('🎉', { timeout: 15_000 });
    await (held as Route | null)?.continue().catch(() => undefined);
    await page.waitForTimeout(500);
    await expect(row.locator('.reaction-pile')).toContainText('👍');
    await expect(row.locator('.reaction-pile')).toContainText('🎉');
    await page.unroute('**/trpc/**');
}

export async function expectEventsConverge(page: Page, scene: Scene, proxy: RealtimeProxy) {
    await showChat(page, 'all');
    proxy.duplicateNext('chat.onMessageCreated');
    await scene.changes.allReply('A reply exactly once', 'converge-duplicate');
    await expect(visibleSurface(page).getByText('A reply exactly once')).toHaveCount(1, {
        timeout: 15_000,
    });
    await page.waitForTimeout(500);
    await expect(visibleSurface(page).getByText('A reply exactly once')).toHaveCount(1);

    await showChat(page, 'product');
    proxy.reverseNextPair('chat.onMessageReactionUpdated');
    const react = (emoji: string, remove = false) =>
        scene.client.chat.react.mutate({
            emoji,
            messageId: scene.anchorId,
            remove,
            serverId: scene.server.id,
        });
    await react('❤️');
    await react('👍', true);
    const row = visibleSurface(page).locator(`[data-message-id="${scene.anchorId}"]`);
    await expect(row.locator('.reaction-pile')).toContainText('❤️', { timeout: 15_000 });
    await expect(row.locator('.reaction-pile')).not.toContainText('👍');
    await expect(row.locator('.reaction-pile')).toContainText('🎉');
}

export async function expectDeletedChatPurged(page: Page, scene: Scene) {
    await showChat(page, 'all');
    const captains = await captainsProjectId(scene.client, scene.server.id);
    for (const agentId of scene.homedAgentIds) {
        await scene.client.agent.setHome.mutate({
            agentId,
            projectId: captains,
            serverId: scene.server.id,
        });
    }
    await scene.client.chat.deleteChannel.mutate({
        chatId: scene.work.chatId,
        confirmation: 'product',
        serverId: scene.server.id,
    });
    await expect(page.getByRole('row', { exact: true, name: 'product' })).toHaveCount(0, {
        timeout: 15_000,
    });
    await sendDesktopEvent(page, 'history');
    await expect(page.getByRole('textbox', { name: 'Message all' })).toBeHidden();
    await expect(
        page.locator('[data-slot="chat-surface"]').getByText('Product anchor for inline replies')
    ).toHaveCount(0, { timeout: 15_000 });
}
