import type {
    PullRequestCheck,
    PullRequestComment,
    PullRequestMergeMethod,
    PullRequestPage,
} from '@haus/api';

export const mergeMethodLabels = {
    merge: 'Merge commit',
    rebase: 'Rebase and merge',
    squash: 'Squash and merge',
} as const satisfies Record<PullRequestMergeMethod, string>;

export function pullRequestStrip({ baseRef, mergeability, reading }: PullRequestPage) {
    switch (mergeability.state) {
        case 'blocked':
            return {
                detail: mergeability.reason,
                status: 'warning',
                title: 'This can’t merge yet',
            } as const;
        case 'checking':
            return {
                detail: null,
                status: 'default',
                title: 'GitHub is checking whether this can merge',
            } as const;
        case 'conflicts':
            return {
                detail: `It has conflicts with ${baseRef}.`,
                status: 'warning',
                title: 'This can’t merge yet',
            } as const;
        case 'ready':
            return {
                detail: optionalChecks[reading.checks],
                status: reading.checks === 'failing' ? 'warning' : 'success',
                title: 'Ready to merge',
            } as const;
        case 'settled':
            return reading.state === 'merged'
                ? ({ detail: null, status: 'success', title: `Merged into ${baseRef}` } as const)
                : ({ detail: null, status: 'default', title: 'Closed without merging' } as const);
    }
}

export function owningTask(tasks: PullRequestPage['tasks']) {
    const reachable = tasks.flatMap(({ chatId, ...task }) => (chatId ? [{ ...task, chatId }] : []));
    return reachable.find((task) => !task.archived) ?? reachable[0] ?? null;
}

export function failingCheckMessage(url: string, check: Pick<PullRequestCheck, 'name' | 'url'>) {
    const details = check.url ? `\n${check.url}` : '';
    return `The check "${check.name}" is failing on ${url}. Please fix it.${details}`;
}

export function conflictsMessage(url: string, baseRef: string) {
    return `${url} has conflicts with ${baseRef}. Please resolve them.`;
}

export function commentMessage(comment: PullRequestComment) {
    const author = comment.author?.login ?? 'A reviewer';
    const place = commentPlace(comment);
    return `${author} left a comment${place ? ` on ${place}` : ''}. Please take care of it.\n${comment.url}`;
}

export function commentPlace({ line, path }: Pick<PullRequestComment, 'line' | 'path'>) {
    if (!path) {
        return null;
    }
    return line ? `${path}:${line}` : path;
}

export function quietChecksLabel(checks: readonly Pick<PullRequestCheck, 'state'>[]) {
    const passed = checks.filter((check) => check.state === 'passing').length;
    const skipped = checks.length - passed;
    return [passed > 0 ? `${passed} passed` : null, skipped > 0 ? `${skipped} skipped` : null]
        .filter((part) => part !== null)
        .join(', ');
}

const optionalChecks = {
    failing: 'A check is failing, but it does not block the merge.',
    none: null,
    passing: null,
    pending: 'Checks are still running, but they do not block the merge.',
    unknown: null,
} as const satisfies Record<PullRequestPage['reading']['checks'], string | null>;
