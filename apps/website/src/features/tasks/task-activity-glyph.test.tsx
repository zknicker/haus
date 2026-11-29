import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskActivityGlyph } from './task-activity-glyph.tsx';

test('a Task glyph names its activity and draws it with the status disc', () => {
    const cases = [
        { label: 'Working', mark: 'pie', task: { activity: 'working', needsYou: false } },
        { label: 'Waiting', mark: 'none', task: { activity: 'waiting', needsYou: false } },
        { label: 'Needs you', mark: 'pie', task: { activity: 'idle', needsYou: true } },
        { label: 'Failed', mark: 'cross', task: { activity: 'failed', needsYou: false } },
        { label: 'Idle', mark: 'check', task: { activity: 'idle', needsYou: false } },
    ] as const;
    for (const { label, mark, task } of cases) {
        const markup = renderToStaticMarkup(<TaskActivityGlyph task={task} />);
        expect(markup).toContain(`aria-label="${label}"`);
        expect(markup).toContain(`data-mark="${mark}"`);
    }
});
