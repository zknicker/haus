import type { RepoReachable } from '@haus/api';

export interface AddRepoRow {
    isAdded: boolean;
    name: string;
    repository: string;
}

export type AddRepoPicker =
    | { kind: 'loading' }
    | { kind: 'results'; rows: readonly AddRepoRow[]; truncated: boolean }
    | { kind: 'empty'; query: string }
    | { kind: 'blocked'; reason: Exclude<RepoReachable['status'], 'ready'> }
    | { kind: 'error'; message: string };

export const addRepoRowLimit = 100;

export function addRepoPicker(input: {
    added: ReadonlySet<string>;
    error: { message: string } | null;
    query: string;
    reachable: RepoReachable | undefined;
}) {
    const { reachable } = input;
    let picker: AddRepoPicker = input.error
        ? { kind: 'error', message: input.error.message }
        : { kind: 'loading' };
    if (reachable && reachable.status !== 'ready') {
        picker = { kind: 'blocked', reason: reachable.status };
    }
    if (reachable?.status === 'ready') {
        const query = input.query.trim();
        const found = reachable.repositories.filter((repository) => matches(repository, query));
        picker =
            found.length === 0
                ? { kind: 'empty', query }
                : {
                      kind: 'results',
                      rows: found.slice(0, addRepoRowLimit).map((repository) => ({
                          isAdded: input.added.has(repository),
                          name: repoName(repository),
                          repository,
                      })),
                      truncated: found.length > addRepoRowLimit,
                  };
    }
    return picker;
}

function matches(repository: string, query: string) {
    const searched = query.includes('/') ? repository : repoName(repository);
    return searched.toLowerCase().includes(query.toLowerCase());
}

function repoName(repository: string) {
    return repository.slice(repository.indexOf('/') + 1);
}

export const blockedPickerText = {
    'github-not-connected': 'Connect GitHub to add repositories.',
    'github-unavailable': 'GitHub didn’t answer. Try again shortly.',
    'no-installation': 'Install the Haus GitHub App on this account first.',
} as const satisfies Record<Exclude<RepoReachable['status'], 'ready'>, string>;
