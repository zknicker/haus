import { createChannelAgent } from '../support/channel-agent.ts';
import { createTestServer } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('two child Tasks appear live under the same request and link back to that handoff after reload', async ({
    page,
}) => {
    const slug = 'task-children';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Parallel work',
        slug,
    });
    const machine = await createChannelAgent({
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    });
    const { chat } = await client.project.create.mutate({
        serverId: server.id,
        key: 'ORD',
        name: 'orders',
    });
    const prompt = 'Fix duplicate order imports. Parallelize the fix and the regression tests.';
    const { task } = await client.task.start.mutate({
        computerId: machine.computerId,
        model: 'gpt-5.6-sol',
        projectId: chat.id,
        prompt,
        requestId: 'req-parallel-imports',
        serverId: server.id,
        title: 'Fix duplicate order imports',
    });
    const parent = await machine.asTask(task);
    const url = (id: string) => `/s/${slug}/tasks/${id}`;
    await page.goto(url(task.shortId));
    const origin = page.locator('[data-message-id]').filter({ hasText: prompt }).first();
    await expect(origin).toBeVisible();
    const fix = 'Make imports idempotent';
    const tests = 'Cover duplicate deliveries';
    const brief =
        'Retrying a webhook should update the existing order without creating a second one.';
    const a = await parent.startTask({ title: fix, brief });
    const b = await parent.startTask({
        title: tests,
        brief: 'Replay the same webhook twice and check the order count.',
    });
    const card = (title: string) => origin.getByRole('button', { name: new RegExp(title, 'u') });
    await expect(origin.getByRole('group', { name: 'Started 2 subtasks' })).toBeVisible();
    await expect(card(fix)).toBeVisible();
    const sidebar = page.getByRole('treegrid', { name: 'Tasks', exact: true });
    const branch = sidebar.getByRole('button', {
        name: /2 subtasks for Fix duplicate order imports/u,
    });
    await expect(sidebar.getByText(fix, { exact: true })).toBeVisible();
    await expect(branch).toHaveAttribute('aria-expanded', 'true');
    await branch.click();
    await expect(sidebar.getByText(fix, { exact: true })).toHaveCount(0);
    await expect(sidebar.getByText(tests, { exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${url(task.shortId)}$`, 'u'));
    await expect(branch).toHaveAttribute('aria-expanded', 'false');
    await branch.press('Enter');
    await expect(sidebar.getByText(tests, { exact: true })).toBeVisible();
    await expect(card(tests)).toBeVisible();
    await expect(card(fix)).toContainText('Working');
    await expect(card(tests)).not.toContainText('task:');
    await expect(card(fix)).not.toContainText(brief);
    const childTask = await client.task.get.query({ serverId: server.id, shortId: a.shortId });
    await client.task.setFollow.mutate({
        serverId: server.id,
        taskId: childTask.id,
        followed: true,
    });
    const worker = await machine.asTask(childTask);
    const finding = 'Reproduced with two concurrent deliveries.';
    await worker.send(finding, 'first-finding');
    await expect(card(fix)).toHaveAccessibleName(/new$/u);
    const childRow = sidebar.getByRole('row', { name: new RegExp(fix, 'u') });
    const unread = childRow.getByRole('img', { name: /unread/u });
    await expect(unread).toBeVisible();
    await expect(unread).toHaveAccessibleName('2 unread');
    await expect(
        sidebar
            .getByRole('row', { name: new RegExp(tests, 'u') })
            .getByRole('img', { name: '1 unread' })
    ).toBeVisible();
    await branch.click();
    await expect(branch).toHaveAccessibleName(/3 unread$/u);
    await branch.click();
    await expect(unread).toBeVisible();
    await origin.getByText(prompt, { exact: true }).hover();
    await card(fix).hover();
    const preview = page.getByRole('tooltip').filter({ hasText: finding });
    await expect(preview).toContainText(a.shortId);
    await expect(preview).toBeVisible();
    await expect(preview).toHaveCSS('opacity', '1');
    await expect(preview).toContainText('GPT-5.6 Sol');
    await expect(card(fix)).not.toContainText(finding);
    await card(fix).click();
    await expect(page).toHaveURL(new RegExp(`${url(a.shortId)}$`, 'u'));
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    await expect(unread).toHaveCount(0);
    await expect(childRow.getByRole('img', { name: 'Working' })).toBeVisible();
    await client.chat.send.mutate({
        chatId: task.chatId ?? '',
        serverId: server.id,
        nonce: 'later-note',
        content: Array.from({ length: 45 }, (_, i) => `Later note ${i}`).join('\n'),
    });
    await page.reload();
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    const back = page.getByLabel(`Back to parent task, ${task.title}`, { exact: true }).first();
    await back.click();
    await expect(page).toHaveURL(new RegExp(`${url(task.shortId)}$`, 'u'));
    await expect(card(tests)).toBeInViewport();
    await card(tests).click();
    await expect(page).toHaveURL(new RegExp(`${url(b.shortId)}$`, 'u'));
    await page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('link', { name: task.title, exact: true, disabled: false })
        .click();
    await expect(page).toHaveURL(new RegExp(`${url(task.shortId)}$`, 'u'));
    await expect(card(fix)).toBeInViewport();
    await card(tests).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(card(fix)).toBeFocused();
    await expect(preview).toHaveCSS('opacity', '1');
});

test('a crew Task opens its child beside the Captain and returns to the same tab', async ({
    page,
}) => {
    const slug = 'crew-children';
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Crew work',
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
    const from = await captain.send('I’ll get the importer fixed.', 'crew-fix', target);
    const title = 'Fix the importer';
    const { shortId } = await captain.startTask({ from, target, title });
    const parent = await captain.asTask(
        await client.task.get.query({ serverId: server.id, shortId })
    );
    const path = `/s/${slug}/captain/${captain.agentId}`;
    await page.goto(path);
    await page.getByRole('button', { name: /^Open task Fix the importer/u }).click();
    const parentTab = page.getByRole('tab', { name: /Fix the importer/u });
    await expect(parentTab).toHaveAttribute('aria-selected', 'true');
    await parent.startTask({ title: 'Check concurrent imports' });
    const child = page.getByRole('button', { name: /^Open task Check concurrent imports/u });
    await expect(page.getByRole('group', { name: 'Started 1 subtask' })).toBeVisible();
    await child.click();
    await expect(page.getByRole('tab', { name: /Check concurrent imports/u })).toHaveAttribute(
        'aria-selected',
        'true'
    );
    await page.getByRole('link', { name: /Back to parent task/u }).click();
    await expect(parentTab).toHaveAttribute('aria-selected', 'true');
    await expect(child).toBeInViewport();
    await expect(page).toHaveURL(new RegExp(`${path}$`, 'u'));
});
