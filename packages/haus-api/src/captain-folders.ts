import * as z from 'zod';
import { idSchema } from './chat.ts';

/**
 * One person's own folders for the Captains in their sidebar. A Captain sits in at most one of
 * that person's folders; a pinned Captain stays a tile wherever it is filed.
 */
export const captainFolderNameSchema = z.string().trim().min(1).max(60);

export const captainFolderSchema = z
    .object({
        agentIds: z.array(idSchema),
        id: idSchema,
        name: captainFolderNameSchema,
    })
    .strict();

export type CaptainFolder = z.infer<typeof captainFolderSchema>;

/** The viewer's folders in their order, each with the Captains filed in it. */
export const captainFoldersSchema = z.object({ folders: z.array(captainFolderSchema) }).strict();

export type CaptainFolders = z.infer<typeof captainFoldersSchema>;

export const captainFoldersInputSchema = z.object({ serverId: idSchema }).strict();

/** `captainFolder.create`: a new last folder, optionally filing one Captain in it. */
export const createCaptainFolderInputSchema = z
    .object({
        agentId: idSchema.optional(),
        name: captainFolderNameSchema,
        serverId: idSchema,
    })
    .strict();

export type CreateCaptainFolderInput = z.infer<typeof createCaptainFolderInputSchema>;

export const renameCaptainFolderInputSchema = z
    .object({
        folderId: idSchema,
        name: captainFolderNameSchema,
        serverId: idSchema,
    })
    .strict();

export type RenameCaptainFolderInput = z.infer<typeof renameCaptainFolderInputSchema>;

/** `captainFolder.delete`: its Captains go back to being unfiled. */
export const deleteCaptainFolderInputSchema = z
    .object({ folderId: idSchema, serverId: idSchema })
    .strict();

export type DeleteCaptainFolderInput = z.infer<typeof deleteCaptainFolderInputSchema>;

/** `captainFolder.move`: files one Captain in a folder, or takes it out with `null`. */
export const moveCaptainInputSchema = z
    .object({
        agentId: idSchema,
        folderId: idSchema.nullable(),
        serverId: idSchema,
    })
    .strict();

export type MoveCaptainInput = z.infer<typeof moveCaptainInputSchema>;
