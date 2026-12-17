import { createChannelAgent, demoAvatar } from '../support/channel-agent.ts';
import { captainsProjectId } from '../support/project.ts';
import { createTestServer, runPsql } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('Work tracks outcomes and leaves decisions in Inbox', async ({ page }, testInfo) => {
    const slug = 'work-overview';
    const { client, server, session } = await createTestServer(page, { displayName: 'Work', slug });
    const setup = {
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId: server.id,
        slug,
        token: session.accessToken,
    };
    const agent = await createChannelAgent({ ...setup, captain: 'Blippy' });
    const tiny = await createChannelAgent({ ...setup, captain: 'Tiny' });
    const projectId = await captainsProjectId(client, server.id);
    await page.setViewportSize({ width: 1440, height: 810 });
    for (const [title, state] of [
        ['Compare market data providers', 'backlog'],
        ['Save chart layouts across devices', 'backlog'],
        ['Add CSV export to studies', 'todo'],
        ['Show invoice dates in local time', 'todo'],
        ['Add a 30-day comparison', 'done'],
        ['Reconcile refunds', 'done'],
    ] as const) {
        await client.issue.create.mutate({
            projectId,
            serverId: server.id,
            title,
            state,
            assignee: { kind: 'captain', agentId: state === 'todo' ? tiny.agentId : agent.agentId },
        });
    }
    let deploymentId = '';
    for (const [number, title, checks, captain] of [
        [184, 'Improve chart responsiveness', 'passing', agent],
        [185, 'Fix campaign import', 'failing', tiny],
        [186, 'Check production health', 'passing', tiny],
    ] as const) {
        const from = await captain.send(title, 'work-' + number);
        const issue =
            number === 186
                ? undefined
                : (
                      await client.issue.create.mutate({
                          projectId,
                          serverId: server.id,
                          title,
                      })
                  ).issue;
        const { shortId } = await captain.startTask({ from, title, issue: issue?.code });
        if (number === 186) {
            deploymentId = (await client.task.get.query({ serverId: server.id, shortId })).id;
        }
        runPsql(
            session.databaseUrl,
            `insert into task_pull_requests (server_id,task_id,repository,number)
        select server_id,id,'demo/app',${number} from tasks where short_id='${shortId}' and server_id='${server.id}';
        insert into pull_request_readings (server_id,repository,number,checks,review,source,state,observed_at,url,additions,changed_files,deletions)
        values ('${server.id}','demo/app',${number},'${checks}','none','github','open',now(),'https://github.com/demo/app/pull/${number}',3,1,0)`
        );
    }
    runPsql(
        session.databaseUrl,
        `update pull_request_readings set state='merged',head_sha='abc',deployments='{"production":{"id":2,"sha":"abc","failed":true}}' where server_id='${server.id}' and number=186`
    );
    await client.member.updateProfile.mutate({
        description: null,
        displayName: 'Ada',
        handle: 'ada',
        serverId: server.id,
    });
    await client.avatar.set.mutate({
        ...demoAvatar('owner.jpg'),
        target: { kind: 'user' },
        serverId: server.id,
    });
    const from = await agent.send('Deploy the chart changes.', 'deploy-origin');
    const { issue: phasebook } = await client.issue.create.mutate({
        projectId,
        serverId: server.id,
        title: 'Redesign Phasebook charts',
        description:
            'Make the charts readable on small screens and verify all eight study combinations in production.',
    });
    const { shortId } = await agent.startTask({
        from,
        issue: phasebook.code,
        title: 'Deploy the Phasebook redesign',
    });
    const task = await client.task.get.query({ serverId: server.id, shortId });
    const assigned = (await client.issue.list.query({ serverId: server.id })).find(
        (item) => item.id === phasebook.id
    );
    if (!assigned) {
        throw new Error('Missing Phasebook issue');
    }
    await client.issue.linkTask.mutate({
        serverId: server.id,
        issueId: assigned.id,
        expectedVersion: assigned.version,
        taskId: deploymentId,
    });
    const crew = await agent.asTask(task);
    await crew.ask({
        addresseeHandle: 'ada',
        question: 'Deployment failed. Roll back to the previous version?',
        evidence: 'The new release failed its health check.',
        nonce: 'rollback',
        options: ['Roll back', 'Retry'],
        recommendedIndex: 0,
    });
    runPsql(
        session.databaseUrl,
        `update agent_inbox set state='seen' where agent_id in (select agent_id from tasks where server_id='${server.id}')`
    );
    await page.getByRole('link', { name: 'Work', exact: true }).click();
    await expect(page).toHaveURL(/\/issues$/u);
    await expect(page.getByText(/PR #185 · Checks failed/u)).toBeVisible();
    await expect(page.getByText(/PR #184 · Awaiting review/u)).toBeVisible();
    await expect(page.getByText(/Roll back to the previous version/u)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Inbox, 1 Decision' })).toBeVisible();
    const header = page.locator('[data-topbar-slot]');
    const display = header.getByRole('button', { name: 'Issue view: All issues, Board' });
    await expect(display).toBeVisible();
    await expect(header.getByText('All issues', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/PR #186 · Deployment failed/u)).toBeVisible();
    await expect(page.getByText('2 tasks', { exact: true })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('board.png') });
    await page.screenshot({
        animations: 'disabled',
        clip: { x: 288, y: 0, width: 1152, height: 184 },
        path: testInfo.outputPath('toolbar.png'),
    });
    await page.setViewportSize({ width: 430, height: 810 });
    await expect(header.getByRole('navigation', { name: 'Breadcrumb' })).toBeHidden();
    await expect(display).toBeInViewport();
    await expect(header.getByRole('button', { name: 'New issue', exact: true })).toBeInViewport();
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('compact.png') });
    await page.setViewportSize({ width: 1440, height: 810 });
    await page.getByText(phasebook.title, { exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Issue details' });
    await expect(panel.getByRole('heading', { name: phasebook.title })).toBeVisible();
    await expect(panel.getByLabel('Linked tasks')).toContainText('Deploy the Phasebook redesign');
    await expect(panel.getByLabel('Linked tasks')).toContainText('Check production health');
    await expect(panel.getByRole('heading', { name: phasebook.title })).toHaveCSS('opacity', '1');
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('detail.png') });
    const bell = panel.getByRole('button', { name: /subscribe (?:to|from) issue/iu });
    const pressed = await bell.getAttribute('aria-pressed');
    await bell.click();
    await expect(bell).toHaveAttribute('aria-pressed', String(pressed !== 'true'));
    await bell.click();
    await expect(bell).toHaveAttribute('aria-pressed', String(pressed === 'true'));
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page
        .getByText('Compare market data providers', { exact: true })
        .dragTo(page.getByText('Show invoice dates in local time'));
    await expect
        .poll(async () => {
            const issues = await client.issue.list.query({ serverId: server.id });
            return issues.find((issue) => issue.code === 'CAP-1')?.state.id;
        })
        .toBe('todo');
    await display.click();
    const board = page.getByRole('menuitemradio', { name: 'Board', exact: true });
    const list = page.getByRole('menuitemradio', { name: 'List', exact: true });
    await expect(board).toBeChecked();
    await page.screenshot({
        animations: 'disabled',
        clip: { x: 0, y: 0, width: 1440, height: 425 },
        path: testInfo.outputPath('display.png'),
    });
    await list.click();
    await expect(
        header.getByRole('button', { name: 'Issue view: All issues, List' })
    ).toBeVisible();
    await expect(page.getByText('1 task', { exact: true })).toHaveCount(2);
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('list.png') });
    await header.getByRole('button', { name: 'Issue view: All issues, List' }).click();
    await expect(list).toBeChecked();
    await board.click();
    await expect(display).toBeVisible();
    await expect(page).toHaveURL(/\/issues$/u);
    await expect(
        client.task.complete.mutate({
            serverId: server.id,
            taskId: task.id,
            expectedVersion: task.version,
            issue: null,
        })
    ).rejects.toThrow(/Decisions/u);
    expect((await client.task.get.query({ serverId: server.id, shortId })).archivedAt).toBeNull();
    await page.goto('/s/' + slug + '/tasks');
    await header.getByRole('button', { name: /Task view/u }).click();
    await page.getByRole('option', { name: 'Archived tasks' }).click();
    await expect(page.getByText('No archived tasks')).toBeVisible();
});

test('completion works from either side and protects open PRs', async ({ page }) => {
    const slug = 'work-complete';
    const { client, server, session } = await createTestServer(page, { displayName: 'Work', slug });
    const serverId = server.id;
    const agent = await createChannelAgent({
        captain: 'Blippy',
        channelName: 'all',
        databaseUrl: session.databaseUrl,
        serverId,
        slug,
        token: session.accessToken,
    });
    const projectId = await captainsProjectId(client, serverId);
    const start = async (title: string) => {
        const from = await agent.send(title, title.replaceAll(' ', '-'));
        const { issue } = await client.issue.create.mutate({ projectId, serverId, title });
        const { shortId } = await agent.startTask({ from, issue: issue.code, title });
        const task = await client.task.get.query({ serverId, shortId });
        runPsql(
            session.databaseUrl,
            `update agent_inbox set state='seen' where agent_id='${task.agentId}'`
        );
        const current = async () =>
            (await client.issue.list.query({ serverId })).find((item) => item.id === issue.id);
        const assigned = await current();
        if (!assigned) {
            throw new Error('Missing Issue');
        }
        return {
            task,
            current,
            assigned,
            read: () => client.task.get.query({ serverId, shortId }),
        };
    };
    const first = await start('Publish charts');
    await expect(
        client.task.complete.mutate({
            serverId,
            taskId: first.task.id,
            expectedVersion: first.task.version,
            issue: null,
        })
    ).rejects.toThrow(/assigned Issues/u);
    expect((await first.current())?.state.id).toBe('in_progress');
    await page.goto('/s/' + slug + '/tasks');
    const row = page
        .getByRole('grid', { name: 'Idle tasks' })
        .getByRole('row', { name: first.task.title, exact: true });
    await row.getByRole('button', { name: 'Issue ' + first.assigned.code }).click();
    await expect(page).toHaveURL('/s/' + slug + '/issues/' + first.assigned.code);
    await page.goBack();
    await row.hover();
    await expect(row.locator('.task-list__menu')).toHaveCSS('opacity', '1');
    await row
        .getByRole('button', { name: first.task.title + ' actions', exact: true })
        .click({ timeout: 4000 });
    await page
        .getByRole('menuitem', { name: 'Complete ' + first.assigned.code + ' and archive' })
        .click();
    await expect.poll(async () => (await first.read()).archivedAt).not.toBeNull();
    expect((await first.current())?.state.id).toBe('done');
    const second = await start('Audit charts');
    const resolve = (issue: typeof second.assigned) =>
        client.issue.update.mutate({
            serverId,
            issueId: issue.id,
            expectedVersion: issue.version,
            patch: { state: 'done' },
        });
    await resolve(second.assigned);
    expect((await second.read()).archivedAt).not.toBeNull();
    const third = await start('Review charts');
    runPsql(
        session.databaseUrl,
        `insert into task_pull_requests (server_id,task_id,repository,number) values ('${serverId}','${third.task.id}','demo/chart',12)`
    );
    await expect(
        client.task.complete.mutate({
            serverId,
            taskId: third.task.id,
            expectedVersion: third.task.version,
            issue: { id: third.assigned.id, version: third.assigned.version },
        })
    ).rejects.toThrow(/PR #12/u);
    expect((await third.current())?.state.type).toBe('open');
    await resolve(third.assigned);
    expect((await third.read()).archivedAt).toBeNull();
});
