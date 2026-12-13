import * as z from 'zod';

export const avatarMediaTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type AvatarMediaType = (typeof avatarMediaTypes)[number];

export const avatarMediaTypeSchema = z.enum(avatarMediaTypes);

/** Upload ceiling, checked after the client resize. */
export const avatarMaxBytes = 512 * 1024;

/** Clients resize to this square before upload; nothing stores the original. */
export const avatarPixelSize = 256;

export const avatarIdSchema = z.string().regex(/^avt_[a-z0-9]{16}$/u);

export type AvatarId = z.infer<typeof avatarIdSchema>;

export function isAvatarId(value: unknown): value is AvatarId {
    return avatarIdSchema.safeParse(value).success;
}

const idSchema = z.string().trim().min(1);

const base64MaxLength = Math.ceil((avatarMaxBytes * 4) / 3) + 8;

export const avatarBytesInputSchema = z
    .object({
        bytesBase64: z
            .string()
            .min(1)
            .max(base64MaxLength)
            .regex(/^[A-Za-z0-9+/]+={0,2}$/u, 'Avatar bytes must be base64.'),
        mediaType: avatarMediaTypeSchema,
    })
    .strict();

export type AvatarBytesInput = z.infer<typeof avatarBytesInputSchema>;

export const avatarTargetSchema = z.discriminatedUnion('kind', [
    z.object({ agentId: idSchema, kind: z.literal('agent') }).strict(),
    z.object({ kind: z.literal('user') }).strict(),
]);

export type AvatarTarget = z.infer<typeof avatarTargetSchema>;

export const setAvatarInputSchema = avatarBytesInputSchema
    .extend({
        serverId: idSchema,
        target: avatarTargetSchema,
    })
    .strict();

export type SetAvatarInput = z.infer<typeof setAvatarInputSchema>;

export const clearAvatarInputSchema = z
    .object({ serverId: idSchema, target: avatarTargetSchema })
    .strict();

export type ClearAvatarInput = z.infer<typeof clearAvatarInputSchema>;

/** `avatarUrl` is null only after clearing; it always matches `avatarId`. */
export const avatarSchema = z
    .object({ avatarId: avatarIdSchema.nullable(), avatarUrl: z.string().nullable() })
    .strict();

export type Avatar = z.infer<typeof avatarSchema>;
