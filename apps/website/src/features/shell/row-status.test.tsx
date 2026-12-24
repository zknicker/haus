import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskActivityGlyph } from '../tasks/task-activity-glyph.tsx';
import { RowStatus } from './row-status.tsx';

test('a working row shows its face in place of the unread count', () => {
    const face = <TaskActivityGlyph task={{ activity: 'working', archivedAt: null }} />;
    const working = renderToStaticMarkup(<RowStatus unreadCount={3} working={face} />);
    expect(working).toContain('aria-label="Working"');
    expect(working).not.toContain('unread');
    expect(renderToStaticMarkup(<RowStatus unreadCount={3} />)).toContain('aria-label="3 unread"');
});

test('large unread counts stay compact with the full number accessible', () => {
    const unread = renderToStaticMarkup(<RowStatus unreadCount={112} />);
    expect(unread).toContain('aria-label="112 unread"');
    expect(unread).toContain('>99+<');
    expect(renderToStaticMarkup(<RowStatus unreadCount={99} />)).toContain('>99<');
});
