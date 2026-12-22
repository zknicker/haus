import type { OpenTaskSlot } from './sidebar-layout.ts';
import type { WalkDirection } from './unread-walk.ts';

export interface VisibleTaskRow {
    hidden: readonly OpenTaskSlot[] | undefined;
    task: OpenTaskSlot;
}

export function visibleTaskRows(tasks: readonly OpenTaskSlot[], folded: ReadonlySet<string>) {
    const rows: VisibleTaskRow[] = [];
    for (let index = 0; index < tasks.length; index++) {
        const task = tasks[index];
        if (!task) {
            continue;
        }
        const skip = folded.has(task.taskId) ? (task.descendants ?? 0) : 0;
        rows.push({
            hidden: skip ? tasks.slice(index + 1, index + 1 + skip) : undefined,
            task,
        });
        index += skip;
    }
    return rows;
}

export function neighborTask(
    rows: readonly VisibleTaskRow[],
    currentShortId: string | null,
    direction: WalkDirection
) {
    const isCurrent = (task: OpenTaskSlot) => task.shortId === currentShortId;
    const current = rows.findIndex((row) => isCurrent(row.task));
    if (current !== -1) {
        return wrapped(rows, direction === 'next' ? current + 1 : current - 1);
    }
    const folding = rows.findIndex((row) => row.hidden?.some(isCurrent));
    if (folding !== -1) {
        return wrapped(rows, direction === 'next' ? folding + 1 : folding);
    }
    return wrapped(rows, direction === 'next' ? 0 : -1);
}

function wrapped(rows: readonly VisibleTaskRow[], index: number) {
    return rows.at(index % rows.length)?.task ?? null;
}
