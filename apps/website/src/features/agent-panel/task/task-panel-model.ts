import * as z from 'zod';

const taskPanelViewSchema = z.discriminatedUnion('tab', [
    z.object({ tab: z.literal('overview') }).strict(),
    z.object({ port: z.number().int(), tab: z.literal('app') }).strict(),
    z.object({ tab: z.literal('pull-request'), url: z.url() }).strict(),
]);

export const taskPanelStateSchema = z
    .object({
        open: z.boolean(),
        seenPorts: z.array(z.number().int()),
        view: taskPanelViewSchema,
    })
    .strict();

export type TaskPanelView = z.infer<typeof taskPanelViewSchema>;
export type TaskPanelState = z.infer<typeof taskPanelStateSchema>;

export const taskOverview: TaskPanelView = { tab: 'overview' };

export function taskPanelState(
    stored: TaskPanelState | undefined,
    runningPorts: readonly number[],
    { coversChat }: { coversChat: boolean }
) {
    if (stored?.open) {
        return { open: true, view: stored.view };
    }
    const fresh = coversChat
        ? undefined
        : runningPorts.find((port) => !stored?.seenPorts.includes(port));
    return fresh === undefined
        ? { open: false, view: stored?.view ?? taskOverview }
        : { open: true, view: { port: fresh, tab: 'app' } satisfies TaskPanelView };
}

export function settledTaskPanel({
    coversChat,
    firstReading,
    runningPorts,
    stored,
}: {
    coversChat: boolean;
    firstReading: boolean;
    runningPorts: readonly number[];
    stored: TaskPanelState | undefined;
}) {
    if (stored?.open) {
        const { view } = stored;
        const stopped = view.tab === 'app' && !runningPorts.includes(view.port);
        return firstReading && stopped ? { open: false, view: taskOverview } : null;
    }
    const { open, view } = taskPanelState(stored, runningPorts, { coversChat });
    return open ? { open, view } : null;
}

export function seenPorts(stored: TaskPanelState | undefined, runningPorts: readonly number[]) {
    return [...new Set([...(stored?.seenPorts ?? []), ...runningPorts])];
}

export function reopenedView(view: TaskPanelView, runningPorts: readonly number[]) {
    return view.tab === 'app' && !runningPorts.includes(view.port) ? taskOverview : view;
}

export function taskPanelTabId(view: TaskPanelView) {
    switch (view.tab) {
        case 'app':
            return `app:${view.port}`;
        case 'pull-request':
            return `pull-request:${view.url}`;
        case 'overview':
            return view.tab;
    }
}

export function taskPanelTabs({
    pullRequestUrls,
    runningPorts,
    view,
}: {
    pullRequestUrls: readonly string[];
    runningPorts: readonly number[];
    view: TaskPanelView;
}) {
    const ports =
        view.tab === 'app' && !runningPorts.includes(view.port)
            ? [...runningPorts, view.port]
            : runningPorts;
    return [
        taskOverview,
        ...ports.map((port) => ({ port, tab: 'app' }) satisfies TaskPanelView),
        ...pullRequestUrls.map((url) => ({ tab: 'pull-request', url }) satisfies TaskPanelView),
    ];
}

export function taskAppPlace(taskId: string, port: number) {
    return `task-app:${taskId}:${port}`;
}
