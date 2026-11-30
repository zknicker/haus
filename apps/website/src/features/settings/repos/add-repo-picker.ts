import type { RepoReachable, RepoReachableEntry } from '@haus/api';

export type AddRepoStep =
    | { kind: 'picking' }
    | { kind: 'adding'; repository: string }
    | { kind: 'added'; repository: string }
    | { kind: 'failed'; message: string; repository: string };

export type AddRepoEvent =
    | { repository: string; type: 'add' }
    | { type: 'succeeded' }
    | { message: string; type: 'failed' };

export function addRepoStep(step: AddRepoStep, event: AddRepoEvent) {
    let next = step;
    if (event.type === 'add' && step.kind !== 'adding') {
        next = { kind: 'adding', repository: event.repository };
    }
    if (event.type === 'succeeded' && step.kind === 'adding') {
        next = { kind: 'added', repository: step.repository };
    }
    if (event.type === 'failed' && step.kind === 'adding') {
        next = { kind: 'failed', message: event.message, repository: step.repository };
    }
    return next;
}

export type AddRepoRowStatus = 'addable' | 'added' | 'adding' | 'failed' | 'on-server';

export interface AddRepoRow {
    message: string | null;
    name: string;
    repository: string;
    status: AddRepoRowStatus;
}

export type AddRepoPicker =
    | { kind: 'idle' }
    | { kind: 'searching'; rows: readonly AddRepoRow[] }
    | { kind: 'results'; rows: readonly AddRepoRow[]; truncated: boolean }
    | { kind: 'empty'; query: string }
    | { kind: 'blocked'; reason: Exclude<RepoReachable['status'], 'ready'> }
    | { kind: 'error'; message: string };

export function addRepoPicker(input: {
    error: { message: string } | null;
    isPlaceholderData: boolean;
    owner: string;
    query: string;
    reachable: RepoReachable | undefined;
    step: AddRepoStep;
}) {
    const { reachable } = input;
    let picker: AddRepoPicker = input.error
        ? { kind: 'error', message: input.error.message }
        : { kind: 'idle' };
    if (reachable && reachable.status !== 'ready') {
        picker = { kind: 'blocked', reason: reachable.status };
    }
    if (reachable?.status === 'ready') {
        const prefix = `${input.owner.toLowerCase()}/`;
        const rows = reachable.repos
            .filter((entry) => entry.repository.toLowerCase().startsWith(prefix))
            .map((entry) => addRepoRow(entry, input.step, prefix.length));
        const query = input.query.trim();
        if (input.isPlaceholderData) {
            picker = { kind: 'searching', rows };
        } else if (rows.length === 0) {
            picker = { kind: 'empty', query };
        } else {
            picker = { kind: 'results', rows, truncated: reachable.truncated };
        }
    }
    return picker;
}

export function reachableQuery(owner: string, query: string) {
    const trimmed = query.trim();
    return trimmed.length > 0 ? trimmed : `${owner}/`;
}

function addRepoRow(entry: RepoReachableEntry, step: AddRepoStep, ownerLength: number) {
    const own = step.kind !== 'picking' && step.repository === entry.repository ? step : null;
    let status: AddRepoRowStatus = entry.onServer ? 'on-server' : 'addable';
    if (own) {
        status = own.kind;
    }
    return {
        message: own?.kind === 'failed' ? own.message : null,
        name: entry.repository.slice(ownerLength),
        repository: entry.repository,
        status,
    } satisfies AddRepoRow;
}

export const blockedPickerText = {
    'github-not-connected': 'Connect GitHub to add repositories.',
    'github-unavailable': 'GitHub didn’t answer. Try again shortly.',
    'no-installation': 'Install the Haus GitHub App on this account first.',
} as const satisfies Record<Exclude<RepoReachable['status'], 'ready'>, string>;
