import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { assertOpaqueId } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

parity('work.issues', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { serverId } = fixture;
        const [seeded] = await fixture.client.issue.list.query({ serverId });
        const projectId = seeded?.projectId ?? fixture.chatId;
        const agents = await fixture.client.agent.list.query({ serverId });
        const agent = agents.find((candidate) => candidate.handle === 'blippy');
        if (!agent) {
            throw new Error('The isolated Server did not seed Blippy.');
        }
        const tasks = await fixture.client.task.list.query({ archived: false, serverId });
        const task = tasks.find(
            (candidate) => candidate.title === 'Fix the sticky sidebar unread badge'
        );
        if (!task) {
            throw new Error('The isolated Server did not seed the sidebar Task.');
        }
        const title = 'Nova board ' + randomUUID();
        const { issue } = await fixture.client.issue.create.mutate({
            projectId,
            serverId,
            state: 'todo',
            title,
        });
        assertOpaqueId(issue.id);
        expect(issue.assignee).toBeNull();
        expect(issue.taskIds).toEqual([]);
        const slug = fixture.sql(`select slug from servers where id='${serverId}'`);

        await openWork(page, slug, 'board');
        await expect(column(page, 'Todo')).toContainText(title);

        const request = {
            agentID: agent.id,
            agentName: agent.displayName,
            code: issue.code,
            issueID: issue.id,
            taskID: task.id,
            taskTitle: task.title,
            title,
        };
        const result = await novaChat<{
            assigneeID: string;
            boardColumns: string[];
            boardStatus: string;
            cardKeptFocus: boolean;
            cardText: string[];
            cardVisible: boolean;
            code: string;
            focusReturned: boolean;
            issueID: string;
            keyLoopContained: boolean;
            listLabel: string;
            savingLocked: boolean;
            taskIDs: string[];
        }>(run, 'issues', chatMarkers(), request);
        expect(result).toMatchObject({
            assigneeID: agent.id,
            boardStatus: 'in_progress',
            cardKeptFocus: true,
            cardVisible: true,
            code: issue.code,
            focusReturned: true,
            issueID: issue.id,
            keyLoopContained: true,
            savingLocked: true,
            taskIDs: [task.id],
        });
        const [heading, detail] = result.cardText;
        expect(heading?.startsWith(issue.code)).toBe(true);
        expect(detail).toBe(agent.displayName + '  ·  1 Task');
        expect(result.listLabel).toContain(title);
        expect(result.listLabel).toContain(issue.code + '  ·  In progress');
        await verifyNovaCaptures(app, run.output, ['nova-board.png', 'nova.png']);

        const saved = (await fixture.client.issue.list.query({ serverId })).find(
            (candidate) => candidate.id === issue.id
        );
        expect(saved).toMatchObject({
            assignee: { agentId: agent.id, kind: 'captain' },
            state: { id: 'in_progress' },
            taskIds: [task.id],
        });

        await page.reload();
        await openWork(page, slug, 'board');
        await expect(column(page, 'In progress')).toContainText(title);
        await expect(column(page, 'Todo').getByText(title)).toHaveCount(0);
        await openWork(page, slug, 'list');
        const group = column(page, 'In progress');
        await expect(group).toContainText(title);
        await expect(group).toContainText(issue.code);
        return { ...result, electronStatus: 'In progress' };
    })
);

async function openWork(page: Page, slug: string, layout: 'board' | 'list') {
    await page.evaluate(
        ({ server, view }) => {
            location.hash = '/s/' + server + '/issues' + (view === 'list' ? '?layout=list' : '');
        },
        { server: slug, view: layout }
    );
    await expect(page.locator('[aria-label$=" issues"]').first()).toBeVisible({
        timeout: 15_000,
    });
}

function column(page: Page, status: string) {
    return page.getByLabel(status + ' issues', { exact: true });
}
