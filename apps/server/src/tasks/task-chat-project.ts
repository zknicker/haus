import { and, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { chatsTable, projectsTable, tasksTable } from '../postgres/schema.ts';

export const chatTasksTable = alias(tasksTable, 'chat_task');
export const chatProjectsTable = alias(projectsTable, 'chat_project');

export const chatTaskJoin = [
    chatTasksTable,
    and(eq(chatTasksTable.serverId, chatsTable.serverId), eq(chatTasksTable.chatId, chatsTable.id)),
] as const;

export const chatProjectJoin = [
    chatProjectsTable,
    and(
        eq(chatProjectsTable.serverId, chatTasksTable.serverId),
        eq(chatProjectsTable.id, chatTasksTable.projectId)
    ),
] as const;

const fromLiveTaskProject = sql`
    from tasks project_task
    join projects project
        on project.server_id = project_task.server_id
        and project.id = project_task.project_id
    where project_task.server_id = ${chatsTable.serverId}
        and project_task.chat_id = ${chatsTable.id}
        and project.deleted_at is null
`;

export const taskProjectLive = sql`(
    ${chatsTable.kind} <> 'task' or exists (select 1 ${fromLiveTaskProject})
)`;

export const taskProjectOpen = sql`(
    ${chatsTable.kind} <> 'task'
    or exists (select 1 ${fromLiveTaskProject} and project.archived_at is null)
)`;
