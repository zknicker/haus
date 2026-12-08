import { pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { avatarsTable } from './avatars.ts';

export const usersTable = pgTable(
    'users',
    {
        avatarId: text('avatar_id').references(() => avatarsTable.id, { onDelete: 'set null' }),
        authSubject: text('auth_subject').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        description: text('description'),
        displayName: text('display_name'),
        email: text('email'),
        id: text('id').primaryKey(),
        timezone: text('timezone'),
    },
    (table) => [uniqueIndex('users_auth_subject_key').on(table.authSubject)]
);
