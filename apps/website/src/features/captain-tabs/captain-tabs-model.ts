import { taskShortIdSchema } from '@haus/api';
import * as z from 'zod';

export const captainTabsSchema = z
    .object({
        selected: taskShortIdSchema.nullable(),
        tasks: z.array(taskShortIdSchema),
    })
    .strict()
    .refine((tabs) => tabs.selected === null || tabs.tasks.includes(tabs.selected), {
        message: 'The selected Task tab is one of the open Task tabs.',
        path: ['selected'],
    });

export type CaptainTabs = z.infer<typeof captainTabsSchema>;

export const captainTabKey = 'captain';

export const noCaptainTabs: CaptainTabs = { selected: null, tasks: [] };

export function openTaskTab(tabs: CaptainTabs, shortId: string) {
    return {
        selected: shortId,
        tasks: tabs.tasks.includes(shortId) ? tabs.tasks : [...tabs.tasks, shortId],
    } satisfies CaptainTabs;
}

export function selectCaptainTab(tabs: CaptainTabs, key: string) {
    const selected = tabs.tasks.find((shortId) => shortId === key) ?? null;
    return selected === tabs.selected ? tabs : { ...tabs, selected };
}

export function taskTabGone({
    errorCode,
    task,
}: {
    errorCode: string | null;
    task: { archivedAt: string | null } | null;
}) {
    return (
        errorCode === 'NOT_FOUND' ||
        errorCode === 'FORBIDDEN' ||
        (task !== null && task.archivedAt !== null)
    );
}

export function closeTaskTab(tabs: CaptainTabs, shortId: string) {
    const index = tabs.tasks.indexOf(shortId);
    if (index === -1) {
        return tabs;
    }
    const tasks = tabs.tasks.filter((candidate) => candidate !== shortId);
    const selected =
        tabs.selected === shortId ? (tasks[index] ?? tasks[index - 1] ?? null) : tabs.selected;
    return { selected, tasks } satisfies CaptainTabs;
}
