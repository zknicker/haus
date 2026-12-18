import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { createAppTestFixture } from '../support/app-session.ts';
import { createChannelAgent } from '../support/channel-agent.ts';
import { assertOpaqueId, createClient, openChannel } from '../support/server.ts';
import { chatMarkers, messageRow, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface TasksObservation {
    taskID: string;
    shortID: string;
    title: string;
    linkLabel: string;
    originPlace: string;
    subtasksInitiallyHidden: boolean;
    subtasks: string[];
    keyLoop: string[];
    opened: boolean;
    archived: boolean;
    archivedSubtaskStatuses: string[];
    linkArchived: boolean;
    focusRestored: boolean;
}

parity('agent.tasks', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { serverId, chatId } = fixture;
        const human = await createAppTestFixture('human');
        fixture.sql(`insert into server_memberships(id,server_id,user_id,role)
            values('mem_nova_tasks','${serverId}','${human.userId}','admin');
            insert into channel_participants(server_id,chat_id,user_id)
            values('${serverId}','${chatId}','${human.userId}') on conflict do nothing`);
        const slug = fixture.sql(`select slug from servers where id='${serverId}'`);
        const captain = await createChannelAgent({
            channelName: 'all',
            databaseUrl: fixture.databaseUrl,
            serverId,
            slug,
            token: human.accessToken,
        });
        const client = createClient(human.accessToken);
        const marker = randomUUID().slice(0, 8);
        const originText = `Fix duplicate order imports ${marker}`;
        const title = `Fix duplicate imports ${marker}`;
        const subtaskTitles = [`Importer change ${marker}`, `Retry tests ${marker}`];
        const origin = await fixture.send(originText);
        const started = await captain.startTask({ from: origin.id, target: '#all', title });
        const task = await client.task.get.query({ serverId, shortId: started.shortId });
        expect(task.origin).toEqual({ chatId, messageId: origin.id });
        const crew = await captain.asTask(task);
        for (const subtask of subtaskTitles) {
            await crew.startTask({ title: subtask });
        }
        const children = async () => {
            const lists = await Promise.all(
                [false, true].map((archived) => client.task.list.query({ archived, serverId }))
            );
            return lists.flat().filter((child) => child.parentTask?.id === task.id);
        };
        await expect
            .poll(async () => (await children()).map((child) => child.title).sort())
            .toEqual([...subtaskTitles].sort());
        const childIds = (await children()).map((child) => child.id);

        assertOpaqueId(task.projectId);
        fixture.sql(`insert into channel_participants(server_id,chat_id,user_id)
            values('${serverId}','${task.projectId}','${fixture.owner}') on conflict do nothing`);
        const active = await fixture.client.task.listActive.query({ serverId });
        expect(active.map((entry) => entry.id)).toContain(task.id);
        await openChannel(page, 'all');
        const link = page.getByRole('button', { name: `Open task ${title},`, exact: false });
        await expect(messageRow(page, origin.id)).toContainText(originText);
        await expect(link.first()).toBeVisible();

        const observed = await novaChat<TasksObservation>(run, 'tasks', chatMarkers(), {
            originID: origin.id,
            originText,
            taskID: task.id,
            shortID: started.shortId,
            title,
            originPlace: '#all',
            subtaskTitles,
        });
        const archived = await client.task.get.query({ serverId, taskId: task.id });
        expect(archived.archivedAt).not.toBeNull();
        const statuses = (await children())
            .map((child) =>
                child.archivedAt
                    ? 'Archived'
                    : child.activity.charAt(0).toUpperCase() + child.activity.slice(1)
            )
            .sort();
        expect(observed).toEqual({
            taskID: task.id,
            shortID: started.shortId,
            title,
            linkLabel: `Open task ${title}, ${started.shortId}`,
            originPlace: '#all',
            subtasksInitiallyHidden: true,
            subtasks: [...subtaskTitles].sort(),
            keyLoop: expect.arrayContaining([
                'dialog.task-origin',
                'dialog.subtasks',
                'dialog.done',
                ...childIds.map((id) => `dialog.subtask/${id}`),
            ]),
            opened: true,
            archived: true,
            archivedSubtaskStatuses: statuses,
            linkArchived: true,
            focusRestored: true,
        });
        expect(observed.keyLoop[0]).toBe('dialog.task-origin');

        await page.reload();
        await openChannel(page, 'all');
        await expect(messageRow(page, origin.id)).toContainText(originText);
        await verifyNovaCaptures(app, run.output, ['nova-details.png', 'nova.png']);
        return {
            chatId,
            originId: origin.id,
            taskId: task.id,
            shortId: started.shortId,
            subtaskIds: childIds,
            archivedAt: archived.archivedAt,
            subtaskStatuses: statuses,
            nova: observed,
        };
    })
);
