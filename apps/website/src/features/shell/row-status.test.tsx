import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskActivityGlyph } from '../tasks/task-activity-glyph.tsx';
import { RowStatus } from './row-status.tsx';

test('an unread Task shows its count, then its activity when read', () => {
    const render = (count: number) =>
        renderToStaticMarkup(
            <RowStatus unreadCount={count}>
                <TaskActivityGlyph task={{ activity: 'working', archivedAt: null }} />
            </RowStatus>
        );
    const unread = render(3);
    expect(unread).toContain('aria-label="3 unread"');
    expect(unread).not.toContain('aria-label="Working"');
    const read = render(0);
    expect(read).toContain('aria-label="Working"');
    expect(read).not.toContain('unread');
});

test('large unread counts stay compact with the full number accessible', () => {
    const unread = renderToStaticMarkup(<RowStatus unreadCount={112} />);
    expect(unread).toContain('aria-label="112 unread"');
    expect(unread).toContain('>99+<');
    expect(renderToStaticMarkup(<RowStatus unreadCount={99} />)).toContain('>99<');
});
