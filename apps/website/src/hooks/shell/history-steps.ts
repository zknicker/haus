export interface HistorySteps {
    back: boolean;
    forward: boolean;
}

export const noHistorySteps: HistorySteps = { back: false, forward: false };

export function appHistorySteps(paths: readonly (string | null)[], index: number) {
    return {
        back: isAppPath(paths[index - 1]),
        forward: isAppPath(paths[index + 1]),
    } satisfies HistorySteps;
}

function isAppPath(path: string | null | undefined) {
    return typeof path === 'string' && path.startsWith('/s/');
}

export function pathFromUrl(url: string | null) {
    if (!url) {
        return null;
    }
    try {
        return new URL(url).pathname;
    } catch {
        return null;
    }
}

export function historyStepsKey(steps: HistorySteps) {
    return `${steps.back ? 1 : 0}${steps.forward ? 1 : 0}`;
}

export function historyStepsFromKey(key: string) {
    return { back: key[0] === '1', forward: key[1] === '1' } satisfies HistorySteps;
}
