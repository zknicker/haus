import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { githubAccountSchema } from './github.ts';
import {
    repoFolderKindSchema,
    repoFolderPathSchema,
    repoFolderStateSchema,
    repoNameSchema,
} from './repos.ts';

/**
 * Whether the Server's Haus GitHub App can reach a repo, so Haus can clone it
 * and a Captain can push to it and open pull requests
 * (specs/github-app-connection.md#git-on-a-computer):
 * - `ready`: a live installation on the owner reaches the repo;
 * - `app-needs-access`: the owner has no live installation (`installation`
 *   null), or the installation is suspended or does not select the repo;
 * - `github-not-connected`: the Server has no GitHub connection or no App;
 * - `github-unavailable`: GitHub did not answer the check.
 */
export const repoGithubAccessSchema = z.discriminatedUnion('status', [
    z.object({ status: z.literal('ready') }).strict(),
    z
        .object({
            installation: z
                .object({
                    account: githubAccountSchema,
                    githubInstallationId: z.number().int().positive(),
                })
                .strict()
                .nullable(),
            status: z.literal('app-needs-access'),
        })
        .strict(),
    z.object({ status: z.literal('github-not-connected') }).strict(),
    z.object({ status: z.literal('github-unavailable') }).strict(),
]);
export type RepoGithubAccess = z.infer<typeof repoGithubAccessSchema>;
export type RepoGithubAccessStatus = RepoGithubAccess['status'];

/**
 * The Server-wide GitHub facts the Repositories banner derives from:
 * `not-connected` when the Server has no Haus GitHub App or no GitHub
 * connection, else the connection and whether any of its installations is
 * live (active, not suspended or removed).
 */
export const serverGithubSchema = z.discriminatedUnion('status', [
    z.object({ status: z.literal('not-connected') }).strict(),
    z
        .object({
            connectionId: idSchema,
            hasLiveInstallation: z.boolean(),
            status: z.literal('connected'),
        })
        .strict(),
]);
export type ServerGithub = z.infer<typeof serverGithubSchema>;

/**
 * `repo.list`: every repo on the Server's list (ADR 0064), the App's access to
 * it, and the Devices that hold a folder for it. A folder's `state` is what its
 * online Device answered, or null when the Device is offline or did not
 * answer. `canManage` is whether the viewer is an Owner or Admin, who add and
 * remove repos and manage GitHub.
 */
export const repoListInputSchema = z.object({ serverId: idSchema }).strict();
export const repoListDeviceSchema = z
    .object({
        computerId: idSchema,
        computerName: z.string().trim().min(1).max(100).nullable(),
        kind: repoFolderKindSchema,
        path: repoFolderPathSchema,
        state: repoFolderStateSchema.nullable(),
    })
    .strict();
export type RepoListDevice = z.infer<typeof repoListDeviceSchema>;
export const repoListEntrySchema = z
    .object({
        devices: z.array(repoListDeviceSchema).max(100),
        githubAccess: repoGithubAccessSchema,
        repository: repoNameSchema,
    })
    .strict();
export type RepoListEntry = z.infer<typeof repoListEntrySchema>;
export const repoListSchema = z
    .object({
        canManage: z.boolean(),
        github: serverGithubSchema,
        repos: z.array(repoListEntrySchema).max(1000),
    })
    .strict();
export type RepoList = z.infer<typeof repoListSchema>;

/**
 * `repo.add`: an Owner or Admin adds a repo by name, with no Device involved.
 * Refuses unless a live installation of the Server's App reaches it, so a typo
 * adds nothing. Publishes `repo.onUpdated`.
 */
export const repoAddInputSchema = z
    .object({ repository: repoNameSchema, serverId: idSchema })
    .strict();
export const repoAddResultSchema = z
    .object({ added: z.boolean(), repository: repoNameSchema })
    .strict();

/**
 * `repo.remove`: an Owner or Admin takes a repo off the Server's list, with
 * every Device's folder record for it; files on disk stay. Refuses while a
 * Haus worktree of one of its folders exists, naming them, and while a Device
 * that holds a folder is offline, naming it. Publishes `repo.onUpdated`.
 */
export const repoRemoveInputSchema = repoAddInputSchema;
export const repoRemoveResultSchema = z
    .object({ removed: z.boolean(), repository: repoNameSchema })
    .strict();

/**
 * `repo.reachable`: the repos the Server's App reaches across its live
 * installations, for the Add repository picker, filtered by `query` on
 * `owner/name`. Each says whether it is already on the Server. `truncated`
 * when more matched than the list holds. Owners and Admins only.
 */
export const repoReachableInputSchema = z
    .object({ query: z.string().trim().min(1).max(200).optional(), serverId: idSchema })
    .strict();
export const repoReachableEntrySchema = z
    .object({ onServer: z.boolean(), private: z.boolean(), repository: repoNameSchema })
    .strict();
export type RepoReachableEntry = z.infer<typeof repoReachableEntrySchema>;
export const repoReachableSchema = z.discriminatedUnion('status', [
    z
        .object({
            repos: z.array(repoReachableEntrySchema).max(500),
            status: z.literal('ready'),
            truncated: z.boolean(),
        })
        .strict(),
    z.object({ status: z.literal('github-not-connected') }).strict(),
    z.object({ status: z.literal('no-installation') }).strict(),
    z.object({ status: z.literal('github-unavailable') }).strict(),
]);
export type RepoReachable = z.infer<typeof repoReachableSchema>;

/** `repo.branches`: the branches a Task can start a Server repo on. */
export const repoBranchesInputSchema = z
    .object({ repository: repoNameSchema, serverId: idSchema })
    .strict();

/**
 * The repo's default branch and its other branches, by name, as the Server's GitHub App reads
 * them. `unavailable` when GitHub is not connected, the App cannot reach the repo, or GitHub
 * does not answer; a Task can still start on a typed ref.
 */
export const repoBranchesSchema = z.discriminatedUnion('status', [
    z
        .object({
            branches: z.array(z.string().min(1).max(255)).max(500),
            defaultBranch: z.string().min(1).max(255),
            status: z.literal('ready'),
            truncated: z.boolean(),
        })
        .strict(),
    z.object({ status: z.literal('unavailable') }).strict(),
]);
export type RepoBranches = z.infer<typeof repoBranchesSchema>;
