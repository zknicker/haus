import type { Announcements } from '@dnd-kit/core';

export type ReorderNoun = 'captain' | 'project';

const spoken = { captain: 'Captain', project: 'project' } as const satisfies Record<
    ReorderNoun,
    string
>;

export function reorderAnnouncements(noun: ReorderNoun) {
    const named = (item: { data: { current?: { name?: unknown } }; id: unknown }) => {
        const name = item.data.current?.name;
        return `${spoken[noun]} ${typeof name === 'string' ? name : String(item.id)}`;
    };
    return {
        onDragCancel: ({ active }) => `Cancelled reordering ${named(active)}.`,
        onDragEnd: ({ active, over }) =>
            over
                ? `Dropped ${named(active)} at ${named(over)}.`
                : `Cancelled reordering ${named(active)}.`,
        onDragOver: ({ active, over }) =>
            over ? `${named(active)} is now at ${named(over)}.` : undefined,
        onDragStart: ({ active }) => `Picked up ${named(active)}.`,
    } satisfies Announcements;
}

export function keyboardReorderAnnouncement(
    noun: ReorderNoun,
    name: string,
    step:
        | { kind: 'cancel' }
        | { kind: 'drop' }
        | { kind: 'move'; position: number; total: number }
        | { kind: 'pick-up' }
) {
    const named = `${spoken[noun]} ${name}`;
    switch (step.kind) {
        case 'pick-up':
            return `Picked up ${named}.`;
        case 'drop':
            return `Dropped ${named}.`;
        case 'cancel':
            return `Cancelled reordering ${named}.`;
        case 'move':
            return `Moved ${named} to position ${step.position} of ${step.total}.`;
    }
}

export function reorderInstructions(noun: ReorderNoun) {
    return {
        draggable: `To reorder a focused ${spoken[noun]}, press space. Use the arrow keys to move it, then press space to drop. Press escape to cancel.`,
    };
}
