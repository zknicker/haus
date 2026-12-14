import { createChannelAgent } from '../support/channel-agent.ts';
import { captainsProjectId } from '../support/project.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

const title = 'Rotate the webhook signing secret';
const brief = 'Rotate the leaked webhook secret and revoke the old one.';
const originLine = 'The webhook secret leaked into a log. Rotating it now.';

test('an Agent-started Task previews under its origin, opens as a place, and archives out of the sidebar', async ({
    page,
}) => {
    const slug = 'task-places';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Task Places',
        slug,
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const originId = await agent.send(originLine, 'task-places-origin');

    await page.goto(`/s/${slug}/chats/${agent.chatId}`);
    const origin = page.locator(`[data-message-id="${originId}"]`);
    await expect(origin).toContainText(originLine);

    const { shortId } = await agent.startTask({ brief, from: originId, title });
    const preview = origin.getByRole('button', {
        name: new RegExp(`^Open task ${title},`, 'u'),
    });
    await expect(preview).toHaveText(title);
    await expect(origin).not.toContainText(brief);
    await origin.getByText(originLine).hover();
    await preview.hover();
    const hint = page.getByRole('tooltip').filter({ hasText: shortId });
    await expect(hint).toHaveCSS('opacity', '1');
    await expect(hint).toContainText(title);
    await expect(hint).not.toContainText(brief);

    const sidebarRow = page
        .getByRole('treegrid', { exact: true, name: 'Tasks' })
        .getByRole('row', { name: new RegExp(title, 'u') });
    await expect(sidebarRow).toBeVisible();
    await expect(
        sidebarRow.getByRole('img', { name: /^(Working|Waiting|Idle|Failed)$/u })
    ).toBeVisible();

    await preview.click();
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/tasks/${shortId}$`, 'u'));
    await expect(
        page
            .getByRole('complementary', { name: 'Task panel' })
            .getByRole('row', { name: 'Started by Orbit · #all' })
    ).toBeVisible();
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    await expect(page.getByText('Orchestrated task', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Full brief' })).toHaveCount(0);

    const composer = page.getByRole('textbox', { name: `Message ${title}` });
    await composer.click();
    await page.keyboard.type('Thanks, ping me when the old one is revoked.');
    await page.keyboard.press('Enter');
    await expect(composer).toHaveText('');
    await expect(
        page.getByText('Thanks, ping me when the old one is revoked.', { exact: true })
    ).toBeVisible();
    const detail = await client.task.get.query({ serverId: server.id, shortId });
    if (!detail.chatId) {
        throw new Error('A started Task has its own Chat.');
    }
    const taskChatId = detail.chatId;
    await expect
        .poll(async () => {
            const messages = await client.chat.messages.query({
                chatId: taskChatId,
                serverId: server.id,
            });
            return messages.messages.map((message) => message.content);
        })
        .toContain('Thanks, ping me when the old one is revoked.');

    const archivedAt = async () =>
        (await client.task.get.query({ serverId: server.id, shortId })).archivedAt;
    const panel = page.getByRole('complementary', { name: 'Task panel' });
    await expect(panel.getByRole('grid', { name: 'Details' })).toBeVisible();
    await panel.getByRole('button', { exact: true, name: 'Archive' }).click();
    await expect.poll(archivedAt).not.toBeNull();
    await expect(sidebarRow).toHaveCount(0);
    await panel.getByRole('button', { exact: true, name: 'Restore' }).click();
    await expect.poll(archivedAt).toBeNull();
    await expect(sidebarRow).toHaveCount(1);

    await page.getByRole('button', { exact: true, name: `${title} actions` }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Archive' }).click();
    await expect.poll(archivedAt).not.toBeNull();
    await expect(sidebarRow).toHaveCount(0);

    await page.goto(`/s/${slug}/tasks?view=archived`);
    const archivedRow = page.getByRole('row', { name: new RegExp(`^${title}`, 'u') });
    await expect(
        archivedRow.getByRole('img', { name: /^Archived, last activity:/u })
    ).toBeVisible();
});

test('a crew brief previews its goal, unfolds as Markdown and links to the original request', async ({
    page,
}) => {
    const slug = 'crew-brief';
    const { server, session } = await createTestServer(page, { displayName: 'Crew brief', slug });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const from = await agent.send('The importer is creating duplicates.', 'import-origin');
    const { shortId } = await agent.startTask({
        brief: [
            'Make **order imports** safe to retry without losing legitimate updates.',
            '',
            '## Scope',
            '',
            '1. Reproduce the race in `orders/import.ts`.',
            '2. Protect both delivery paths.',
            '   - Webhook retries',
            '   - Store reconnects',
            '',
            '## Verification',
            '',
            'Replay the same delivery twice and check that a later address change still applies.',
        ].join('\n'),
        from,
        title: 'Fix duplicate imports',
    });
    await page.goto(`/s/${slug}/tasks/${shortId}`);
    const task = page.getByRole('region', { name: 'Messages' });
    const scope = task.getByRole('heading', { name: 'Scope' });
    await expect(
        task.getByText('Make order imports safe to retry without losing legitimate updates.')
    ).toBeVisible();
    await expect(scope).toBeHidden();
    await task.getByRole('button', { name: 'Full brief' }).press('Enter');
    await expect(scope).toBeVisible();
    await expect(task.locator('strong').filter({ hasText: 'order imports' })).toBeVisible();
    await expect(task.locator('ol code')).toHaveText('orders/import.ts');
    await expect(task.locator('ol ul li')).toHaveCount(2);
    await task.getByRole('button', { name: 'Hide brief' }).click();
    await expect(scope).toBeHidden();
    await task.getByLabel('Open original message in #all').click();
    await expect(page.locator(`[data-message-id="${from}"]`)).toBeInViewport();
});

test('an Issue-only start shows the work before the crew writes a message', async ({ page }) => {
    const slug = 'crew-issue';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Issue brief',
        slug,
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const from = await agent.send('I’ll have the importer checked.', 'issue-origin');
    const { issue } = await client.issue.create.mutate({
        description: 'Reconnecting a store sometimes imports an order twice.',
        projectId: await captainsProjectId(client, server.id),
        serverId: server.id,
        title: 'Fix duplicate imports',
    });
    const { shortId } = await agent.startTask({ from, issue: issue.code, title: issue.title });
    await page.goto(`/s/${slug}/tasks/${shortId}`);
    const messages = page.getByRole('region', { name: 'Messages' });
    await expect(messages.getByText('Orchestrated by Orbit')).toBeVisible();
    await expect(messages.getByText(issue.description)).toBeVisible();
    await expect(messages.locator('[data-message-id]')).toHaveCount(0);
    await messages.getByRole('link', { name: issue.code }).click();
    await expect(page).toHaveURL(`/s/${slug}/issues/${issue.code}`);
});
