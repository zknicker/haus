import { sql } from 'drizzle-orm';
import {
    check,
    foreignKey,
    pgTable,
    text,
    timestamp,
    type UpdateDeleteAction,
    unique,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { computersTable } from './computers.ts';
import { serversTable } from './servers.ts';
import { taskKeysTable } from './task-keys.ts';

export const projectsTable = pgTable(
    'projects',
    {
        archivedAt: timestamp('archived_at', { withTimezone: true }),
        archivedByUserId: text('archived_by_user_id'),
        color: text('color'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        defaultTaskComputerId: text('default_task_computer_id'),
        deletedAt: timestamp('deleted_at', { withTimezone: true }),
        deletedByUserId: text('deleted_by_user_id'),
        description: text('description'),
        icon: text('icon'),
        id: text('id').primaryKey(),
        name: text('name').notNull(),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        taskKeyId: text('task_key_id').notNull(),
    },
    (table) => [
        unique('projects_server_id_key').on(table.serverId, table.id),
        unique('projects_task_key_id_key').on(table.taskKeyId),
        uniqueIndex('projects_server_name_key').on(table.serverId, sql`lower(${table.name})`),
        foreignKey({
            columns: [table.serverId, table.taskKeyId],
            foreignColumns: [taskKeysTable.serverId, taskKeysTable.id],
            name: 'projects_task_key_fk',
        }),
        foreignKey({
            columns: [table.serverId, table.defaultTaskComputerId],
            foreignColumns: [computersTable.serverId, computersTable.id],
            name: 'projects_default_task_computer_fk',
        }).onDelete('set null (default_task_computer_id)' as UpdateDeleteAction),
        check(
            'projects_archive_shape',
            sql`(${table.archivedAt} is null) = (${table.archivedByUserId} is null)`
        ),
        check(
            'projects_delete_shape',
            sql`(${table.deletedAt} is null) = (${table.deletedByUserId} is null)`
        ),
        check(
            'projects_description_length',
            sql`${table.description} is null or char_length(${table.description}) between 1 and 500`
        ),
    ]
);
