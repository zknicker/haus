import type { Locator } from '@playwright/test';
import { createChannelAgent } from '../support/channel-agent.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

const title = 'Apply the new listing price';
const brief = 'Update the listing price and confirm it shows on the page.';
const ackLine = 'On it. Starting a Task for the listing price.';
const secondTitle = 'Check the listing photos';
const secondLine = 'Starting a second Task for the photos.';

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
    const { shortId } = await captain.startTask({ brief, from: ackId, target, title });
    const secondId = await captain.send(secondLine, 'captain-task-tabs-second', target);
    await captain.startTask({ from: secondId, target, title: secondTitle });

    const captainUrl = `/s/${slug}/captain/${captain.agentId}`;
    await page.goto(captainUrl);
    const ack = page.locator(`[data-message-id="${ackId}"]`);
    await expect(ack).toContainText(ackLine);
    const tabs = page.getByRole('tablist', { exact: true, name: 'Orbit tabs' });
    await expect(tabs).toHaveCount(0);
    const captainPanel = page.getByRole('complementary', { name: 'Captain panel' });
    const crew = captainPanel.getByRole('grid', { name: 'Crew' });
    await expect(crew.getByRole('row', { name: new RegExp(title, 'u') })).toBeVisible();
    await expect(
        crew
            .getByRole('row', { name: new RegExp(title, 'u') })
            .getByRole('img', { name: /^(Working|Waiting|Idle|Failed)$/u })
    ).toBeVisible();

    const card = ack.getByRole('button', { name: new RegExp(`^Open task ${title}`, 'u') });
    await expect(card).toHaveText(title);
    await expect(ack).not.toContainText(brief);
    await card.click({ modifiers: ['ControlOrMeta'] });
    await expect(page).toHaveURL(new RegExp(`/s/${slug}/tasks/${shortId}$`, 'u'));
    await expect(page.getByRole('complementary', { name: 'Task panel' })).toBeVisible();
    await page.goto(captainUrl);

    await card.click();
    const taskTab = tabs.getByRole('tab', { name: new RegExp(title, 'u') });
    await expect(taskTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: new RegExp(title, 'u') })).toBeVisible();
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: `Message ${title}` })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${captainUrl}$`, 'u'));
    await expect(captainPanel).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Task panel' })).toHaveCount(0);

    await crew.getByRole('row', { name: new RegExp(secondTitle, 'u') }).click();
    const secondTab = tabs.getByRole('tab', { name: new RegExp(secondTitle, 'u') });
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => indicatorOffset(secondTab)).toBeLessThan(1);

    await secondTab.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(taskTab).toBeFocused();
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tooltip').getByText(title, { exact: true })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(taskTab).toHaveAttribute('aria-selected', 'true');

    await page.goto(`${captainUrl}?message=${ackId}`);
    await expect(tabs.getByRole('tab', { exact: true, name: 'Orbit' })).toHaveAttribute(
        'aria-selected',
        'true'
    );
    await expect(ack).toBeVisible();
    await expect(page.getByText('Could not find that message')).toHaveCount(0);

    await taskTab.click();
    await page.getByRole('button', { exact: true, name: `Close ${title}` }).click();
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { exact: true, name: `Close ${secondTitle}` }).click();
    await expect(tabs).toHaveCount(0);
    await expect(ack).toContainText(ackLine);
});

async function indicatorOffset(tab: Locator) {
    return await tab.evaluate((element) => {
        const indicator = element.querySelector('[data-slot="tabs-indicator"]');
        if (!indicator) {
            return Number.POSITIVE_INFINITY;
        }
        return Math.abs(
            indicator.getBoundingClientRect().left - element.getBoundingClientRect().left
        );
    });
}
