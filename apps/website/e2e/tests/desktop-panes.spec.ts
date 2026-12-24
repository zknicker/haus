import type { Locator } from '@playwright/test';
import { createChannelAgent } from '../support/channel-agent.ts';
import {
    desktopPane,
    installDesktopBrowserStub,
    openDesktopWindow,
    sendDesktopEvent,
} from '../support/desktop-browser-stub.ts';
import { createProjectWithAgents } from '../support/project.ts';
import { createTestServer, openChannel, openSection, sectionLink } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('the sidebar navigates the window in place, and Back and Forward walk it', async ({
    page,
}) => {
    await installDesktopBrowserStub(page);
    const { server } = await createTestServer(page, {
        displayName: 'Desktop panes nav',
        slug: 'desktop-panes-nav',
    });
    await openDesktopWindow(page, `/s/${server.slug}`);
    const left = desktopPane(page, 'primary');
    const composer = left.getByRole('textbox', { name: 'Message all' });

    await openChannel(page, 'all');
    await expect(composer).toBeVisible();
    await openSection(page, 'Work');
    await expect(trail(left)).toContainText('Work');
    await expect(composer).toBeHidden();

    await sendDesktopEvent(page, 'history');
    await expect(composer).toBeVisible();
    await page.getByRole('button', { exact: true, name: 'Forward' }).click();
    await expect(trail(left)).toContainText('Work');
    await page.getByRole('button', { exact: true, name: 'Back' }).click();
    await expect(composer).toBeVisible();
    await expect(desktopPane(page, 'secondary')).toHaveCount(0);
});

test('a page opens on the right, the sidebar keeps to the left, and close drops the right pane', async ({
    page,
}) => {
    await installDesktopBrowserStub(page);
    const { server, session } = await createTestServer(page, {
        displayName: 'Desktop panes',
        slug: 'desktop-panes-split',
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug: server.slug,
        token: session.accessToken,
    });
    const originId = await agent.send('Pane task origin', 'pane-task-origin');
    const title = 'Pane task';
    await agent.startTask({ from: originId, title });
    await openDesktopWindow(page, `/s/${server.slug}/chats/${agent.chatId}`);
    const left = desktopPane(page, 'primary');
    const right = desktopPane(page, 'secondary');
    const chatComposer = left.getByRole('textbox', { name: 'Message all' });
    const taskComposer = right.getByRole('textbox', { name: `Message ${title}` });
    const taskRow = page.getByRole('row', { exact: true, name: title });

    await expect(chatComposer).toBeVisible();
    await sectionLink(page, 'Work').click({ modifiers: ['ControlOrMeta'] });
    await expect(trail(right)).toContainText('Work');
    await expect(right).toHaveAttribute('data-focused', 'true');
    await expect(chatComposer).toBeVisible();
    await sendDesktopEvent(page, 'close');
    await expect(right).toHaveCount(0);
    await expect(chatComposer).toBeVisible();

    await taskRow.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Open on the right' }).click();
    await expect(taskComposer).toBeVisible();
    await expect(chatComposer).toBeVisible();

    await openSection(page, 'Drive');
    await expect(trail(left)).toContainText('Drive');
    await expect(left).toHaveAttribute('data-focused', 'true');
    await expect(taskComposer).toBeVisible();
    await taskRow.click();
    await expect(right).toHaveAttribute('data-focused', 'true');
    await expect(trail(left)).toContainText('Drive');

    await page.reload();
    await expect(trail(left)).toContainText('Drive');
    await expect(taskComposer).toBeVisible();
    await expect(right).toHaveAttribute('data-focused', 'true');

    await sendDesktopEvent(page, 'close');
    await expect(right).toHaveCount(0);
    await expect(trail(left)).toContainText('Drive');
    await expect(page.locator('html')).not.toHaveAttribute('data-window-closed', 'true');
    await sendDesktopEvent(page, 'close');
    await expect(page.locator('html')).toHaveAttribute('data-window-closed', 'true');
    await expect(trail(left)).toContainText('Drive');
});

test('closing the left side keeps the right page mounted', async ({ page }) => {
    await installDesktopBrowserStub(page);
    const { server } = await createTestServer(page, {
        displayName: 'Desktop panes close left',
        slug: 'desktop-panes-close-left',
    });
    await openDesktopWindow(page, `/s/${server.slug}`);
    await openChannel(page, 'all');
    const left = desktopPane(page, 'primary');
    const right = desktopPane(page, 'secondary');
    const chatComposer = left.getByRole('textbox', { name: 'Message all' });
    await expect(chatComposer).toBeVisible();
    await sectionLink(page, 'Work').click({ modifiers: ['ControlOrMeta'] });
    await expect(trail(right)).toContainText('Work');
    await right.evaluate((pane) => pane.setAttribute('data-e2e-pane', 'right'));
    await right
        .locator('[data-page-scroll]')
        .evaluate((list) => list.setAttribute('data-e2e-page', 'right'));

    await chatComposer.click();
    await expect(left).toHaveAttribute('data-focused', 'true');
    await sendDesktopEvent(page, 'close');
    await expect(right).toHaveCount(0);
    await expect(chatComposer).toHaveCount(0);
    await expect(trail(left)).toContainText('Work');
    await expect(left).toHaveAttribute('data-e2e-pane', 'right');
    await expect(left.locator('[data-page-scroll]')).toHaveAttribute('data-e2e-page', 'right');
});

test('Back returns the Tasks list to where it was scrolled', async ({ page }) => {
    await installDesktopBrowserStub(page);
    const { server, session } = await createTestServer(page, {
        displayName: 'Desktop panes scroll',
        slug: 'desktop-panes-scroll',
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug: server.slug,
        token: session.accessToken,
    });
    for (let number = 1; number <= 12; number += 1) {
        await agent.startTask({ title: `Scroll task ${number}` });
    }
    await page.setViewportSize({ height: 480, width: 1280 });
    await openDesktopWindow(page, `/s/${server.slug}/tasks`);
    const left = desktopPane(page, 'primary');
    const list = left.locator('[data-page-scroll]');
    const scrollTop = () => list.evaluate((element) => element.scrollTop);
    const lastTask = list.getByRole('row').last();
    await expect(list.getByRole('row')).toHaveCount(12);
    await lastTask.scrollIntoViewIfNeeded();
    const scrolled = await scrollTop();
    expect(scrolled).toBeGreaterThan(0);
    await lastTask.click();
    await expect(left.getByRole('textbox', { name: /^Message Scroll task/u })).toBeVisible();
    await sendDesktopEvent(page, 'history');
    await expect(list.getByRole('row')).toHaveCount(12);
    await expect.poll(scrollTop).toBe(scrolled);
});

test('a hidden kept chat keeps its draft and leaves its unread alone', async ({ page }) => {
    await installDesktopBrowserStub(page);
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Hidden chats',
        slug: 'desktop-panes-hidden',
    });
    await client.member.updateProfile.mutate({
        description: null,
        displayName: 'Ada',
        handle: 'ada',
        serverId: server.id,
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug: server.slug,
        token: session.accessToken,
    });
    await createProjectWithAgents(client, {
        agentIds: [agent.agentId],
        name: 'product',
        serverId: server.id,
    });
    await openDesktopWindow(page, `/s/${server.slug}`);
    await openChannel(page, 'all');
    const composer = page.getByRole('textbox', { name: 'Message all' });
    await composer.fill('Keep this draft');

    await openChannel(page, 'product');
    await expect(page.getByRole('textbox', { name: 'Message product' })).toBeVisible();
    await expect(composer).toBeHidden();
    await expect(page.locator('[data-kept-chat-view="hidden"]')).toHaveCount(1);

    const message = 'Ready when you are.';
    await agent.send(`[@Ada](user://${agent.ownerUserId}) ${message}`, 'hidden-1');
    const unread = page
        .getByRole('treegrid', { exact: true, name: 'Team room' })
        .getByRole('img', { exact: true, name: '1 unread' });
    await expect(unread).toBeVisible();
    await expect(page.locator('[data-kept-chat-view="hidden"]')).toContainText(message);
    await expect(unread).toBeVisible();

    await openChannel(page, 'all');
    await expect(composer).toHaveText('Keep this draft');
    await expect(unread).toHaveCount(0);
});

function trail(pane: Locator) {
    return pane.getByRole('navigation', { name: 'Breadcrumb' });
}
