import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskActivityGlyph } from './task-activity-glyph.tsx';

test('a Task glyph names the current activity or its last activity when archived', () => {
    for (const [activity, label] of [
        ['working', 'Working'],
        ['waiting', 'Waiting'],
        ['failed', 'Failed'],
        ['idle', 'Idle'],
    ] as const) {
        const markup = renderToStaticMarkup(
            <TaskActivityGlyph task={{ activity, archivedAt: null }} />
        );
        expect(markup).toContain(`aria-label="${label}"`);
        const archived = renderToStaticMarkup(
            <TaskActivityGlyph task={{ activity, archivedAt: '2026-12-14T14:30:00Z' }} />
        );
        expect(archived).toContain(`aria-label="Archived, last activity: ${label}"`);
    }
});
