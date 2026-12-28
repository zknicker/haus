import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';

/**
 * `chat.onMessageCreated`: a message committed. `sequence` lets the App skip
 * a tail read its cache already covers. The author, kind, reply author, and
 * Task origin author are the facts `messageNotificationReason` reads.
 */
export const messageCreatedEventSchema = z
    .object({
        /** The message in another chat this one was sent because of, which now links to it. */
        asked: z.object({ chatId: idSchema, messageId: idSchema }).strict().optional(),
        authorUserId: idSchema.nullable(),
        /** A message one Captain sent to another Captain's chat. */
        betweenCaptains: z.boolean(),
        chatId: idSchema,
        conversationKind: z.enum(['channel', 'dm', 'captain']),
        mentionedUserIds: z.array(idSchema),
        messageId: idSchema,
        /** People this message already notified; the event that counts a turn's last text names them. */
        notifiedUserIds: z.array(idSchema),
        /** Text a Task wrote while its turn runs. Its last one is announced again, counted, at the end. */
        progress: z.boolean(),
        replyToAuthorUserId: idSchema.nullable(),
        sequence: z.number().int().positive(),
        serverId: idSchema,
        taskId: idSchema.nullable(),
        /** The human author of the Task's origin Message; null outside a Task or for an Agent's. */
        taskOriginAuthorUserId: idSchema.nullable(),
    })
    .strict()
    .refine((event) => event.taskId !== null || event.taskOriginAuthorUserId === null, {
        message: 'Only a message in a Task names a Task origin author.',
        path: ['taskOriginAuthorUserId'],
    });

export type MessageCreatedEvent = z.infer<typeof messageCreatedEventSchema>;

/** `chat.onMessageReactionUpdated`: one message's reaction set changed. */
export const messageReactionUpdatedEventSchema = z
    .object({
        chatId: idSchema,
        messageId: idSchema,
        serverId: idSchema,
    })
    .strict();

export type MessageReactionUpdatedEvent = z.infer<typeof messageReactionUpdatedEventSchema>;

/** `chat.onRead`: the subscriber's own read marker moved. Delivered to the reader only. */
export const chatReadEventSchema = z
    .object({
        chatId: idSchema,
        sequence: z.number().int().nonnegative(),
        serverId: idSchema,
        taskId: idSchema.nullable(),
    })
    .strict();

export type ChatReadEvent = z.infer<typeof chatReadEventSchema>;

/**
 * `chat.onLifecycle`: one Chat's existence changed. `created` for a new
 * Channel or a DM's first resolution, `updated` for a rename, appearance, or
 * Agent participant change, plus the archive lifecycle. Chat-access scoped,
 * except `deleted`, which reaches every Server member: the Chat is already
 * gone from access, and the event carries only ids.
 */
export const chatLifecycleEventSchema = z
    .object({
        action: z.enum(['archived', 'created', 'deleted', 'unarchived', 'updated']),
        chatId: idSchema,
        serverId: idSchema,
    })
    .strict();

export type ChatLifecycleEvent = z.infer<typeof chatLifecycleEventSchema>;
