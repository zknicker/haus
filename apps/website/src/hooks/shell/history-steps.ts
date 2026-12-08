export interface HistorySteps {
    back: boolean;
    forward: boolean;
}

export const noHistorySteps: HistorySteps = { back: false, forward: false };

export function appHistorySteps(paths: readonly (string | null)[], index: number): HistorySteps {
    return { back: isAppPath(paths[index - 1]), forward: isAppPath(paths[index + 1]) };
}

function isAppPath(path: string | null | undefined): boolean {
    return typeof path === 'string' && path.startsWith('/s/');
}

export function pathFromUrl(url: string | null): string | null {
    if (!url) {
        return null;
    }
    try {
        return new URL(url).pathname;
    } catch {
        return null;
    }
}

export function historyStepsKey(steps: HistorySteps): string {
    return `${steps.back ? 1 : 0}${steps.forward ? 1 : 0}`;
}

export function historyStepsFromKey(key: string): HistorySteps {
    return { back: key[0] === '1', forward: key[1] === '1' };
}
