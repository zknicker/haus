import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskActivityGlyph } from './task-activity-glyph.tsx';

test('a Task glyph names its activity and draws it with the status disc', () => {
    const cases = [
        { label: 'Working', mark: 'pie', task: { activity: 'working' } },
        { label: 'Waiting', mark: 'none', task: { activity: 'waiting' } },
        { label: 'Failed', mark: 'cross', task: { activity: 'failed' } },
        { label: 'Idle', mark: 'check', task: { activity: 'idle' } },
    ] as const;
    for (const { label, mark, task } of cases) {
        const markup = renderToStaticMarkup(<TaskActivityGlyph task={task} />);
        expect(markup).toContain(`aria-label="${label}"`);
        expect(markup).toContain(`data-mark="${mark}"`);
    }
});
