import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { taskShortIdSchema } from './task-short-id.ts';

/**
 * A repo on the Server's list (ADR 0060): a GitHub `owner/name`, lower-cased at
 * the boundary so the same repo never lists twice.
 */
export const repoNameSchema = z
    .string()
    .trim()
    .min(3)
    .max(200)
    .regex(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/u, 'A repo reads as owner/name.')
    .refine((value) => !value.split('/').some((part) => part === '.' || part === '..'), {
        message: 'A repo owner or name is never . or ..',
    })
    .transform((value) => value.toLowerCase());
export type RepoName = z.infer<typeof repoNameSchema>;

/** An absolute folder path on a Computer. */
export const repoFolderPathSchema = z
    .string()
    .trim()
    .min(2)
    .max(1024)
    .refine((value) => value.startsWith('/'), { message: 'A folder path is absolute.' });

/** Who linked a folder. */
export const repoFolderAdderSchema = z
    .object({ name: z.string().trim().min(1).max(200), userId: idSchema })
    .strict();

/**
 * How a folder came to be (ADR 0064): `linked` is a person's own checkout,
 * linked by the Device's attacher; `haus-clone` is a clone Haus made in the
 * Device's Repos folder when a checkout needed the repo.
 */
export const repoFolderKindSchema = z.enum(['linked', 'haus-clone']);
export type RepoFolderKind = z.infer<typeof repoFolderKindSchema>;

const repoFolderFields = {
    addedAt: z.iso.datetime({ offset: true }),
    computerId: idSchema,
    path: repoFolderPathSchema,
    repository: repoNameSchema,
};

/** One repo folder: where a repo lives on one Computer. One per repo per Computer. */
export const repoFolderSchema = z.discriminatedUnion('kind', [
    z
        .object({
            ...repoFolderFields,
            addedBy: repoFolderAdderSchema,
            kind: z.literal('linked'),
        })
        .strict(),
    z.object({ ...repoFolderFields, kind: z.literal('haus-clone') }).strict(),
]);
export type RepoFolder = z.infer<typeof repoFolderSchema>;

/** Whether a folder is still there with its origin, as its online Computer answers. */
export const repoFolderStateSchema = z.enum(['present', 'missing', 'other-origin']);
export type RepoFolderState = z.infer<typeof repoFolderStateSchema>;

/** Each folder's state, by path. */
export const repoFolderStatesSchema = z
    .object({
        states: z
            .array(z.object({ path: repoFolderPathSchema, state: repoFolderStateSchema }).strict())
            .max(500),
    })
    .strict();
export type RepoFolderStates = z.infer<typeof repoFolderStatesSchema>;

/** A git checkout a scan found: its real path and the GitHub repo its `origin` names. */
export const repoCheckoutFoundSchema = z
    .object({ path: repoFolderPathSchema, repository: repoNameSchema })
    .strict();
export type RepoCheckoutFound = z.infer<typeof repoCheckoutFoundSchema>;

/**
 * Where a `repo-checkout` gets its repo on the Computer (ADR 0064): `folder` is
 * the Computer's folder for it; `clone` has the Computer clone it as the Haus
 * GitHub App into `<reposFolder>/<owner>/<name>`, or reuse a clone already
 * there, with a null `reposFolder` naming the Computer's default.
 */
export const repoCheckoutSourceSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('folder'), path: repoFolderPathSchema }).strict(),
    z.object({ kind: z.literal('clone'), reposFolder: repoFolderPathSchema.nullable() }).strict(),
]);
export type RepoCheckoutSource = z.infer<typeof repoCheckoutSourceSchema>;

/** `haus repo list`: every repo on the Server's list with the Computers that have a folder for it. */
export const agentRepoListSchema = z
    .object({
        repos: z
            .array(
                z
                    .object({
                        computers: z
                            .array(
                                z
                                    .object({
                                        computerId: idSchema,
                                        name: z.string().trim().min(1).max(100).nullable(),
                                    })
                                    .strict()
                            )
                            .max(100),
                        repository: repoNameSchema,
                    })
                    .strict()
            )
            .max(1000),
    })
    .strict();
export type AgentRepoList = z.infer<typeof agentRepoListSchema>;

/**
 * Whose session a `repo-checkout` is for, which names its branch. The Server's
 * gate sets it, like `source`: a Captain works on `haus/<agent-id>/<name>`, a
 * Task on `haus/<short-id>-<slug>` with the slug of its title at first checkout
 * (ADR 0062).
 */
export const repoCheckoutSessionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('captain') }).strict(),
    z
        .object({
            kind: z.literal('task'),
            shortId: taskShortIdSchema,
            title: z.string().trim().min(1).max(200),
        })
        .strict(),
]);
export type RepoCheckoutSession = z.infer<typeof repoCheckoutSessionSchema>;

/**
 * `haus repo checkout` (ADR 0060): the runner never sends `source` or
 * `session`; the Server's gate sets them, and refuses a repo that is not on the
 * Server's list.
 */
export const repoCheckoutOperationSchema = z
    .object({
        kind: z.literal('repo-checkout'),
        ref: z.string().trim().min(1).max(200).nullable(),
        repository: repoNameSchema,
        session: repoCheckoutSessionSchema.optional(),
        source: repoCheckoutSourceSchema.optional(),
    })
    .strict();

/** An Agent's worktree goes 7 days after it was last used, once it is clean. */
export const agentWorktreeIdleMs = 7 * 24 * 60 * 60 * 1000;

/** A Captain's branch: `haus/<agent-id>/<name>`. */
export function agentRepoBranch(agentId: string, repository: string) {
    const name = repository.split('/')[1] ?? repository;
    return `haus/${agentId}/${name}`;
}

/** A Task's branch: `haus/<short-id>-<slug>`, the slug a short kebab form of its title. */
export function taskRepoBranch(shortId: string, title: string) {
    return `${taskRepoBranchPrefix(shortId)}${titleSlug(title) || 'task'}`;
}

/** Every branch of a Task starts with this, whatever its title was at first checkout. */
export function taskRepoBranchPrefix(shortId: string) {
    return `haus/${shortId}-`;
}

function titleSlug(title: string) {
    return title
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/gu, '-')
        .replace(/^-+/u, '')
        .slice(0, maxSlugLength)
        .replace(/-+$/u, '');
}

const maxSlugLength = 40;
