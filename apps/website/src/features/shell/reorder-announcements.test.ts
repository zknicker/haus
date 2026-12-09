import { expect, test } from 'bun:test';
import {
    keyboardReorderAnnouncement,
    reorderAnnouncements,
    reorderInstructions,
} from './reorder-announcements.ts';

const item = (id: string, name: string) => ({ data: { current: { name } }, id }) as never;

test('pointer announcements name the row kind being reordered', () => {
    expect(reorderAnnouncements('captain').onDragStart?.({ active: item('a', 'Blippy') })).toBe(
        'Picked up Captain Blippy.'
    );
    expect(
        reorderAnnouncements('project').onDragEnd?.({
            active: item('a', 'eng'),
            over: item('b', 'sec'),
        } as never)
    ).toBe('Dropped project eng at project sec.');
    expect(reorderInstructions('captain').draggable).toStartWith(
        'To reorder a focused Captain, press space.'
    );
});

test('keyboard steps speak the same row kind', () => {
    expect(keyboardReorderAnnouncement('captain', 'Tiny', { kind: 'pick-up' })).toBe(
        'Picked up Captain Tiny.'
    );
    expect(
        keyboardReorderAnnouncement('project', 'eng', { kind: 'move', position: 2, total: 3 })
    ).toBe('Moved project eng to position 2 of 3.');
});
