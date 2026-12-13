export interface PlanWindow {
    id: string;
    resetsAt: string | null;
    usedPercent: number;
}

export interface DisplayPlanWindow extends PlanWindow {
    label: string;
}

export function selectWindow(windows: PlanWindow[], id: string, label: string) {
    const window = windows.find((candidate) => candidate.id === id);
    return (window ? { ...window, label } : null) satisfies DisplayPlanWindow | null;
}

export function percentLeft(window: Pick<PlanWindow, 'usedPercent'>) {
    return Math.round(100 - window.usedPercent);
}

export function usageColor(usedPercent: number) {
    if (usedPercent >= 90) {
        return 'danger' satisfies 'accent' | 'danger' | 'warning';
    }
    return (usedPercent >= 75 ? 'warning' : 'accent') satisfies 'accent' | 'danger' | 'warning';
}
