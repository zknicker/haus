import { createChannelAgent } from '../support/channel-agent.ts';
import { createTestServer, runPsql } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('hiding idle Tasks is a local preference and keeps the conversation searchable', async ({
    page,
}, testInfo) => {
    const slug = 'work-sidebar';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Sidebar',
        slug,
    });
    const agent = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const title = 'Compare chart libraries';
    const from = await agent.send(title, 'library-research');
    const { shortId } = await agent.startTask({ from, title });
    const task = await client.task.get.query({ serverId: server.id, shortId });
    runPsql(
        session.databaseUrl,
        `update agent_delivery set stopped=true where agent_id='${task.agentId}';
        update chats set last_activity_at=now()-interval '5 days' where id='${task.chatId}'`
    );
    await page.goto('/s/' + slug + '/tasks');
    await expect(page.getByText(title, { exact: true })).toHaveCount(1);
    await page.goto('/s/' + slug + '/settings/preferences');
    const select = page.getByRole('button', { name: /Hide idle tasks in the sidebar/u });
    await select.click();
    await expect(page.getByRole('option', { name: 'Never' })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('settings.png') });
    await page.getByRole('option', { name: 'Never' }).click();
    await page.goto('/s/' + slug + '/tasks');
    await expect(page.getByRole('treegrid', { name: 'Tasks', exact: true })).toContainText(title);
    expect((await client.task.get.query({ serverId: server.id, shortId })).archivedAt).toBeNull();
});
