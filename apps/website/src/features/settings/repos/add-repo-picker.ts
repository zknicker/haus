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
    private: boolean;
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
        const rows = reachable.repos.map((entry) => addRepoRow(entry, input.step));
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

function addRepoRow(entry: RepoReachableEntry, step: AddRepoStep) {
    const own = step.kind !== 'picking' && step.repository === entry.repository ? step : null;
    let status: AddRepoRowStatus = entry.onServer ? 'on-server' : 'addable';
    if (own) {
        status = own.kind;
    }
    return {
        message: own?.kind === 'failed' ? own.message : null,
        private: entry.private,
        repository: entry.repository,
        status,
    } satisfies AddRepoRow;
}

export const blockedPickerText = {
    'github-not-connected': 'Connect GitHub under Haus → GitHub to add repositories.',
    'github-unavailable': 'GitHub did not answer. Try again shortly.',
    'no-installation': 'Install the Haus GitHub App on an account under Haus → GitHub first.',
} as const satisfies Record<Exclude<RepoReachable['status'], 'ready'>, string>;
