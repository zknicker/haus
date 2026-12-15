import { createChannelAgent } from '../support/channel-agent.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('picked and typed answers each appear once as replies after reload', async ({ page }) => {
    const slug = 'chat-decisions';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Decisions',
        slug,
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
        slug,
        token: session.accessToken,
    });
    await agent.send('I drafted a note about the Express upgrade.', 'draft');
    const ask = (question: string, nonce: string) =>
        agent.ask({
            addresseeHandle: 'ada',
            evidence: 'Tracking is available. The customer will receive the note by email.',
            nonce,
            question,
            options: ['Send as written', 'Hold off'],
            recommendedIndex: 1,
        });
    await ask('Should I send this note?', 'send-note');
    await page.goto(`/s/${slug}/chats/${agent.chatId}`);
    const choice = page.getByRole('button', { name: 'Hold off' });
    await expect(choice).toBeVisible();
    const bubble = page.locator('[data-side="start"] .transcript-bubble');
    const [first, second] = await bubble.evaluateAll((nodes) =>
        nodes.map((node) => {
            const style = getComputedStyle(node);
            return [
                Number.parseFloat(style.borderTopLeftRadius),
                Number.parseFloat(style.borderBottomLeftRadius),
            ];
        })
    );
    expect(first[1]).toBeLessThan(first[0]);
    expect(second[0]).toBeLessThan(second[1]);
    await choice.click();
    const replies = page.locator('[data-side="end"] .transcript-bubble');
    await expect(replies.getByText('Hold off', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Answered by Ada')).not.toBeVisible();
    await expect(page.locator('[data-inline-reply-preview]')).not.toBeVisible();
    await ask('How should I change the draft?', 'revise-note');
    await agent.send('I’ll wait for your wording.', 'wait-for-revision');
    await expect(page.getByText('I’ll wait for your wording.')).toBeVisible();
    const write = page.getByRole('button', { name: 'Write a reply' });
    await write.click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await write.click();
    const answer =
        'Please revise it. Acknowledge that the order is already on its way and explain what the Express upgrade changes. Leave the note in drafts for me to review.';
    await page.getByPlaceholder('Reply to Orbit').fill(answer);
    await page.getByRole('button', { name: 'Send answer' }).click();
    await expect(replies.getByText(answer, { exact: true })).toBeVisible();
    await page.reload();
    await expect(replies.getByText(answer, { exact: true })).toHaveCount(1);
    await expect(replies.getByText('Hold off', { exact: true })).toHaveCount(1);
    await expect(write).toHaveCount(0);
    await expect(page.locator('[data-inline-reply-preview]:visible')).toHaveCount(1);
    await expect(page.getByText('Answered by Ada').filter({ visible: true })).toHaveCount(1);
});
