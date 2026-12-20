import { createChannelAgent } from '../support/channel-agent.ts';
import { captainsProjectId } from '../support/project.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('a Captain mention stays visible in the discussion on the Issue page and in the drawer', async ({
    page,
}, testInfo) => {
    const slug = 'issue-discussion';
    const { client, server, session } = await createTestServer(page, { displayName: 'Work', slug });
    const serverId = server.id;
    await createChannelAgent({
        captain: 'Tiny',
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId,
        slug,
        token: session.accessToken,
    });
    const projectId = await captainsProjectId(client, serverId);
    const { issue } = await client.issue.create.mutate({
        projectId,
        serverId,
        title: 'Agree on a reporting window for daily spend',
        description:
            'Recent spend can change as new reports arrive. Decide which days to use for pacing and for the month-end close.',
    });
    await client.issue.comment.mutate({
        body: 'The daily report is refreshed twice after its first import. We can keep the original pacing view.',
        issueId: issue.id,
        serverId,
    });
    await client.issue.update.mutate({
        issueId: issue.id,
        serverId,
        expectedVersion: issue.version,
        patch: { state: 'canceled' },
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto('/s/' + slug + '/issues/' + issue.code);
    const activity = page.getByRole('region', { name: 'Activity', exact: true });
    const composer = activity.getByRole('textbox', { name: 'Leave a comment' });
    await composer.fill(
        '@tiny Here are the reporting rules we agreed on for January.\n\n1. Judge performance over the last two weeks.\n2. Check recent dips against the source report.\n3. Use figures at least 15 days old for month-end totals.\n\nCan you confirm these work for the team?'
    );
    await activity.getByRole('button', { name: 'Comment', exact: true }).click();
    const mention = activity.getByText('Tiny', { exact: true });
    await expect(mention).toBeVisible();
    await expect(composer).toHaveValue('');
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('issue.png') });
    await page.goto('/s/' + slug + '/issues?issue=' + issue.code);
    await expect(page.getByRole('dialog', { name: 'Issue details' })).toBeVisible();
    await activity.getByRole('tab', { name: 'Comments' }).click();
    await expect(mention).toBeVisible();
    await expect(activity.getByText(/moved it from/u)).toHaveCount(0);
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('drawer.png') });
});
