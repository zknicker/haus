import { chatMessageReplyReferenceSchema, chatMessageReplySchema, idSchema } from '@haus/api';
import * as z from 'zod';

const chatMessageAuthorProfileResponseSchema = z.looseObject({
    avatarUrl: z.string().nullable(),
    deleted: z.boolean(),
    description: z.string().nullable(),
    displayName: z.string().min(1),
});

const chatMessageAuthorResponseSchema = z.discriminatedUnion('kind', [
    z.looseObject({
        agentId: idSchema,
        kind: z.literal('agent'),
        profile: chatMessageAuthorProfileResponseSchema.optional(),
    }),
    z.looseObject({
        kind: z.literal('human'),
        profile: chatMessageAuthorProfileResponseSchema.optional(),
        userId: idSchema,
    }),
]);

const chatMessageReplyReferenceResponseSchema = z.looseObject({
    ...chatMessageReplyReferenceSchema.shape,
    author: chatMessageAuthorResponseSchema,
});

export const chatMessageReplyResponseSchema = z.looseObject({
    ...chatMessageReplySchema.shape,
    parent: chatMessageReplyReferenceResponseSchema,
    root: chatMessageReplyReferenceResponseSchema,
});
