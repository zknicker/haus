import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import {
    repoCheckoutFoundSchema,
    repoFolderKindSchema,
    repoFolderPathSchema,
    repoFolderSchema,
    repoNameSchema,
} from './repos.ts';

/**
 * Where Haus clones a repo a checkout needs on this Device (ADR 0060). `default` is
 * `<dataRoot>/servers/<serverId>/repos`, null until the Computer reports it;
 * `chosen` is a path the attacher picked. A change applies to new clones only.
 */
export const reposFolderSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('default'), path: repoFolderPathSchema.nullable() }).strict(),
    z.object({ kind: z.literal('chosen'), path: repoFolderPathSchema }).strict(),
]);
export type ReposFolder = z.infer<typeof reposFolderSchema>;

const deviceInputSchema = z.object({ computerId: idSchema, serverId: idSchema }).strict();

/**
 * `computer.repos`: the Device's Repos folder and folders. `canEdit` is
 * whether the viewer attached it, the only person who links, changes a
 * folder, or sets the Repos folder; `canRemove` adds Owners and Admins.
 */
export const computerReposInputSchema = deviceInputSchema;
export const computerReposSchema = z
    .object({
        canEdit: z.boolean(),
        canRemove: z.boolean(),
        folders: z.array(repoFolderSchema).max(500),
        reposFolder: reposFolderSchema,
    })
    .strict();
export type ComputerRepos = z.infer<typeof computerReposSchema>;

/** `computer.repoFolderStates`: whether each folder is still there, asked of the online Computer. */
export const computerRepoFolderStatesInputSchema = deviceInputSchema;

/**
 * `computer.setReposFolder`: the attacher picks the Repos folder, or null for
 * the default. The online Computer creates it if needed and checks it is
 * writable. Publishes `computer.updated`.
 */
export const computerSetReposFolderInputSchema = deviceInputSchema
    .extend({ path: repoFolderPathSchema.nullable() })
    .strict();
export const computerReposFolderResultSchema = z
    .object({ reposFolder: reposFolderSchema })
    .strict();

/**
 * A checkout a scan found, with whether its repo is on the Server and this
 * Device's folder for that repo, if it has one.
 */
export const repoScanCheckoutSchema = repoCheckoutFoundSchema
    .extend({
        deviceFolder: z
            .object({ kind: repoFolderKindSchema, path: repoFolderPathSchema })
            .strict()
            .nullable(),
        onServer: z.boolean(),
    })
    .strict();
export type RepoScanCheckout = z.infer<typeof repoScanCheckoutSchema>;

/** `computer.scanRepoFolders`: the attacher scans a path on the online Computer for checkouts. */
export const computerScanRepoFoldersInputSchema = deviceInputSchema
    .extend({ path: repoFolderPathSchema })
    .strict();
export const computerRepoScanSchema = z
    .object({ checkouts: z.array(repoScanCheckoutSchema).max(500), path: repoFolderPathSchema })
    .strict();
export type ComputerRepoScan = z.infer<typeof computerRepoScanSchema>;

/**
 * What linking one checkout did:
 * - `linked`: it is now the Device's folder for its repo; `addedToServer` when
 *   the repo joined the Server's list with it (Owners and Admins only);
 * - `unchanged`: it already was;
 * - `refused`: `not-on-server` (the repo is not on the Server and the viewer
 *   cannot add it), `conflict` (the Device has another folder for the repo,
 *   or the path is its folder for another), or `failed` (the Computer could
 *   not read it as a GitHub checkout), with text a person can read.
 */
export const repoLinkOutcomeSchema = z.discriminatedUnion('status', [
    repoCheckoutFoundSchema
        .extend({ addedToServer: z.boolean(), status: z.literal('linked') })
        .strict(),
    repoCheckoutFoundSchema.extend({ status: z.literal('unchanged') }).strict(),
    z
        .object({
            message: z.string().trim().min(1).max(500),
            path: repoFolderPathSchema,
            reason: z.enum(['not-on-server', 'conflict', 'failed']),
            status: z.literal('refused'),
        })
        .strict(),
]);
export type RepoLinkOutcome = z.infer<typeof repoLinkOutcomeSchema>;

/**
 * `computer.linkRepoFolders`: the attacher links checkouts. The online Computer
 * reads each one's real path and `origin`. Publishes `computer.updated`, and
 * `repo.onUpdated` when a repo joined the Server's list.
 */
export const computerLinkRepoFoldersInputSchema = deviceInputSchema
    .extend({ paths: z.array(repoFolderPathSchema).min(1).max(100) })
    .strict();
export const computerLinkRepoFoldersSchema = z
    .object({ outcomes: z.array(repoLinkOutcomeSchema).max(100) })
    .strict();
export type ComputerLinkRepoFolders = z.infer<typeof computerLinkRepoFoldersSchema>;

/**
 * `computer.changeRepoFolder`: the attacher re-points a linked folder. The new
 * path's `origin` must name the same repo. Refuses for a Haus clone, and
 * while a Haus worktree of the old folder exists, naming them.
 */
export const computerChangeRepoFolderInputSchema = deviceInputSchema
    .extend({ path: repoFolderPathSchema, repository: repoNameSchema })
    .strict();
export const computerChangeRepoFolderResultSchema = repoCheckoutFoundSchema
    .extend({ changed: z.boolean() })
    .strict();

/**
 * `computer.removeRepoFolder`: unlink a checkout (its files stay) or remove a
 * Haus clone (the online Device deletes its files, see `remove-clone`). The
 * attacher, an Owner, or an Admin; refuses while a Haus worktree of it exists,
 * naming them.
 */
export const computerRemoveRepoFolderInputSchema = deviceInputSchema
    .extend({ repository: repoNameSchema })
    .strict();
export const computerRemoveRepoFolderResultSchema = z
    .object({ removed: z.boolean(), repository: repoNameSchema })
    .strict();

/**
 * `POST /computer/repos/{add,remove,list,scan,folder}`: `haus-computer repo`
 * acting as the signed-in person. The CLI reads the machine itself: `add`
 * sends the checkout it inspected, `scan` the checkouts it found, `folder` a
 * Repos folder it prepared (null for the default).
 */
export const computerCliRepoPaths = {
    add: '/computer/repos/add',
    folder: '/computer/repos/folder',
    list: '/computer/repos/list',
    remove: '/computer/repos/remove',
    scan: '/computer/repos/scan',
} as const;

const cliScopeSchema = z
    .object({ accessToken: z.string().min(1).max(500), computerId: idSchema })
    .strict();

export const computerCliRepoAddInputSchema = cliScopeSchema.extend(repoCheckoutFoundSchema.shape);
export const computerCliRepoRemoveInputSchema = cliScopeSchema.extend({
    repository: repoNameSchema,
});
export const computerCliRepoListInputSchema = cliScopeSchema;
export const computerCliRepoListSchema = z
    .object({
        computerName: z.string().trim().min(1).max(100),
        folders: z.array(repoFolderSchema).max(500),
        reposFolder: reposFolderSchema,
    })
    .strict();
export type ComputerCliRepoList = z.infer<typeof computerCliRepoListSchema>;
export const computerCliRepoScanInputSchema = cliScopeSchema.extend({
    checkouts: z.array(repoCheckoutFoundSchema).max(500),
    path: repoFolderPathSchema,
});
export const computerCliRepoFolderInputSchema = cliScopeSchema.extend({
    path: repoFolderPathSchema.nullable(),
});
