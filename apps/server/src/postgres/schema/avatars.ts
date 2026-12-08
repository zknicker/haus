import type { AvatarMediaType } from '@haus/api/avatar';
import { sql } from 'drizzle-orm';
import { check, customType, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const bunBytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
    dataType: () => 'bytea',
});

export const avatarsTable = pgTable(
    'avatars',
    {
        byteSize: integer('byte_size').notNull(),
        bytes: bunBytea('bytes').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        id: text('id').primaryKey(),
        mediaType: text('media_type').notNull().$type<AvatarMediaType>(),
        sha256: text('sha256').notNull(),
    },
    (table) => [
        check('avatars_id_shape', sql`${table.id} ~ '^avt_[a-z0-9]{16}$'`),
        check(
            'avatars_media_type',
            sql`${table.mediaType} in ('image/jpeg', 'image/png', 'image/webp')`
        ),
        check('avatars_size', sql`${table.byteSize} > 0 and ${table.byteSize} <= 2097152`),
        check('avatars_sha256', sql`${table.sha256} ~ '^[a-f0-9]{64}$'`),
    ]
);
