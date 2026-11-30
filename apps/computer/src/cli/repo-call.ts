import { repoNameSchema } from '@haus/api';

export const repoUsage =
    'Run haus-computer repo add <path>, repo scan <path>, repo list, repo folder [<path> | --default], or repo remove <owner/name>, each with an optional /server-slug.';

type Slug = string | undefined;

export type RepoCall =
    | { kind: 'add'; path: string; slug: Slug }
    | { kind: 'folder'; path: string | null; slug: Slug }
    | { kind: 'list'; slug: Slug }
    | { kind: 'remove'; repository: string; slug: Slug }
    | { kind: 'scan'; path: string; slug: Slug }
    | { kind: 'show-folder'; slug: Slug };

export function readRepoCall(args: readonly string[]) {
    const [action, first, second, ...extra] = args;
    if (extra.length > 0) {
        throw new Error(repoUsage);
    }
    if (action === 'list' && second === undefined) {
        return { kind: 'list', slug: slugOf(first) } satisfies RepoCall;
    }
    if ((action === 'add' || action === 'scan') && first !== undefined) {
        return { kind: action, path: first, slug: slugOf(second) } satisfies RepoCall;
    }
    if (action === 'folder' && first === undefined) {
        return { kind: 'show-folder', slug: undefined } satisfies RepoCall;
    }
    if (action === 'folder' && first !== undefined) {
        return {
            kind: 'folder',
            path: first === '--default' ? null : first,
            slug: slugOf(second),
        } satisfies RepoCall;
    }
    if (action === 'remove' && first !== undefined) {
        const repository = repoNameSchema.safeParse(first);
        if (!repository.success) {
            throw new Error(`"${first}" is not a repo. A repo reads as owner/name.`);
        }
        return {
            kind: 'remove',
            repository: repository.data,
            slug: slugOf(second),
        } satisfies RepoCall;
    }
    throw new Error(repoUsage);
}

function slugOf(arg: string | undefined) {
    if (arg === undefined) {
        return undefined;
    }
    if (!/^\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(arg)) {
        throw new Error(`Choose a Server as /server-slug, not "${arg}". ${repoUsage}`);
    }
    return arg.slice(1);
}
