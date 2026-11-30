import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import {
    repoCheckoutFoundSchema,
    repoFolderPathSchema,
    repoFolderStatesSchema,
    repoNameSchema,
} from './repos.ts';

/**
 * Server to Computer: one question about folders on this machine.
 * - `inspect` reads a folder's real path and the GitHub repo its `origin` names;
 * - `check` says whether each listed folder is still there with that origin;
 * - `worktrees` lists the Haus worktrees of a folder;
 * - `scan` finds the GitHub checkouts at a path: the path itself when it is
 *   one, otherwise its direct child folders that are;
 * - `prepare-repos-folder` makes sure a Repos folder exists (creating it) and
 *   is writable; a null path names the Computer's default;
 * - `remove-clone` deletes Haus's clone of a repo: only a checkout of that
 *   repo at `<Repos folder>/<owner>/<name>`, in the Device's chosen Repos
 *   folder or the default one, with no Haus worktrees.
 */
export const repoFolderOperationSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('inspect'), path: repoFolderPathSchema }).strict(),
    z
        .object({
            folders: z
                .array(
                    z.object({ path: repoFolderPathSchema, repository: repoNameSchema }).strict()
                )
                .max(500),
            kind: z.literal('check'),
        })
        .strict(),
    z.object({ kind: z.literal('worktrees'), path: repoFolderPathSchema }).strict(),
    z.object({ kind: z.literal('scan'), path: repoFolderPathSchema }).strict(),
    z
        .object({
            kind: z.literal('prepare-repos-folder'),
            path: repoFolderPathSchema.nullable(),
        })
        .strict(),
    z
        .object({
            kind: z.literal('remove-clone'),
            path: repoFolderPathSchema,
            reposFolder: repoFolderPathSchema.nullable(),
            repository: repoNameSchema,
        })
        .strict(),
]);
export type RepoFolderOperation = z.infer<typeof repoFolderOperationSchema>;

export const repoFolderRequestSchema = z
    .object({
        operation: repoFolderOperationSchema,
        requestId: idSchema,
        type: z.literal('repo-folder-request'),
    })
    .strict();
export type RepoFolderRequest = z.infer<typeof repoFolderRequestSchema>;

/**
 * The Computer's answer, one kind per operation, or `failed` with text a
 * person can read. A `scan` answers the real path it scanned; a
 * `prepare-repos-folder` answers the real path and whether it is the default;
 * a `remove-clone` answers whether it deleted anything (false when the clone
 * was already gone).
 */
export const repoFolderAnswerSchema = z.discriminatedUnion('kind', [
    repoCheckoutFoundSchema.extend({ kind: z.literal('inspect') }).strict(),
    repoFolderStatesSchema.extend({ kind: z.literal('check') }).strict(),
    z
        .object({
            kind: z.literal('worktrees'),
            worktrees: z.array(repoFolderPathSchema).max(1000),
        })
        .strict(),
    z
        .object({
            checkouts: z.array(repoCheckoutFoundSchema).max(500),
            kind: z.literal('scan'),
            path: repoFolderPathSchema,
        })
        .strict(),
    z
        .object({
            isDefault: z.boolean(),
            kind: z.literal('prepare-repos-folder'),
            path: repoFolderPathSchema,
        })
        .strict(),
    z
        .object({
            kind: z.literal('remove-clone'),
            path: repoFolderPathSchema,
            removed: z.boolean(),
        })
        .strict(),
    z.object({ error: z.string().trim().min(1).max(500), kind: z.literal('failed') }).strict(),
]);
export type RepoFolderAnswer = z.infer<typeof repoFolderAnswerSchema>;

export const repoFolderResultSchema = z
    .object({
        answer: repoFolderAnswerSchema,
        requestId: idSchema,
        type: z.literal('repo-folder-result'),
    })
    .strict();
export type RepoFolderResult = z.infer<typeof repoFolderResultSchema>;
