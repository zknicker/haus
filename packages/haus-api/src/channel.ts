import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { chatSchema } from './chat.ts';

export const channelNameSchema = z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/u);

export const channelCreateInputSchema = z
    .object({
        agentIds: z.array(idSchema).default([]),
        name: channelNameSchema,
        serverId: idSchema,
        userIds: z.array(idSchema).default([]),
    })
    .strict();

export type ChannelCreateInput = z.infer<typeof channelCreateInputSchema>;

/** `created` is false when the name was already a channel; `chat` is then that channel, unchanged. */
export const channelCreateResultSchema = z
    .object({ chat: chatSchema, created: z.boolean() })
    .strict();

export type ChannelCreateResult = z.infer<typeof channelCreateResultSchema>;

export const channelRenameInputSchema = z
    .object({ chatId: idSchema, name: channelNameSchema, serverId: idSchema })
    .strict();

export type ChannelRenameInput = z.infer<typeof channelRenameInputSchema>;

/** Joining is adding yourself. */
export const channelAddMembersInputSchema = z
    .object({
        agentIds: z.array(idSchema).default([]),
        chatId: idSchema,
        serverId: idSchema,
        userIds: z.array(idSchema).default([]),
    })
    .strict();

export type ChannelAddMembersInput = z.infer<typeof channelAddMembersInputSchema>;

/** Leaving is removing yourself. */
export const channelRemoveMemberInputSchema = z.union([
    z.object({ agentId: idSchema, chatId: idSchema, serverId: idSchema }).strict(),
    z.object({ chatId: idSchema, serverId: idSchema, userId: idSchema }).strict(),
]);

export type ChannelRemoveMemberInput = z.infer<typeof channelRemoveMemberInputSchema>;

export const channelMutationResultSchema = z.object({ chat: chatSchema }).strict();

/**
 * - `CHANNEL_MEMBER_HAS_WORK`: that Captain still has active reminders, triggers or open Claims in
 *   the channel; the message lists them.
 * - `CHANNEL_MEMBER_RETIRED`: a retired Captain cannot be added.
 */
export const channelErrorCodeSchema = z.enum([
    'CHANNEL_MEMBER_HAS_WORK',
    'CHANNEL_MEMBER_RETIRED',
    'CHANNEL_NAME_TAKEN',
]);

export type ChannelErrorCode = z.infer<typeof channelErrorCodeSchema>;
