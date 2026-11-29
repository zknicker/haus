import { createChannelAgent } from '../support/channel-agent.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

const title = 'Apply the new listing price';
const brief = 'Update the listing price and confirm it shows on the page.';
const ackLine = 'On it. Starting a Task for the listing price.';

test('a crew Task opens as a tab beside the Captain tab, with one side panel', async ({ page }) => {
    const slug = 'captain-task-tabs';
    const { session, server } = await createTestServer(page, {
        displayName: 'Captain Task Tabs',
        slug,
    });
    const captain = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const target = 'captain:@orbit';
    const ackId = await captain.send(ackLine, 'captain-task-tabs-ack', target);
    await captain.startTask({ brief, from: ackId, target, title });

    await page.goto(`/s/${slug}/captain/${captain.agentId}`);
    const ack = page.locator(`[data-message-id="${ackId}"]`);
    await expect(ack).toContainText(ackLine);
    const tabs = page.getByRole('tablist', { exact: true, name: 'Orbit tabs' });
    await expect(tabs).toHaveCount(0);
    const captainPanel = page.getByRole('complementary', { name: 'Captain panel' });
    await expect(captainPanel).toBeVisible();
    const captainUrl = page.url();

    await ack.getByRole('button', { name: new RegExp(`^Open task ${title}`, 'u') }).click();
    const taskTab = tabs.getByRole('tab', { name: new RegExp(title, 'u') });
    await expect(taskTab).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.getByRole('tab', { exact: true, name: 'Orbit' })).toBeVisible();
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: `Message ${title}` })).toBeVisible();
    await expect(page).toHaveURL(captainUrl);
    await expect(captainPanel).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Task panel' })).toHaveCount(0);
    await expect(page.getByRole('button', { exact: true, name: `${title} actions` })).toBeVisible();

    await tabs.getByRole('tab', { exact: true, name: 'Orbit' }).click();
    await expect(ack).toContainText(ackLine);
    await expect(page.getByRole('textbox', { name: `Message ${title}` })).toHaveCount(0);

    await captainPanel
        .getByRole('grid', { name: 'Crew' })
        .getByRole('row', { name: new RegExp(title, 'u') })
        .click();
    await expect(taskTab).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.getByRole('tab')).toHaveCount(2);

    await page.getByRole('button', { exact: true, name: `Close ${title}` }).click();
    await expect(tabs).toHaveCount(0);
    await expect(ack).toContainText(ackLine);
});
