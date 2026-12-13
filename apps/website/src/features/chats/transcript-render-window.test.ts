import { expect, test } from 'bun:test';
import { budget, end, renderedIds, turns } from './transcript-render-window.fixture.ts';
import { createTranscriptRenderWindow } from './transcript-render-window.ts';

test('renders everything where IntersectionObserver is missing', () => {
    const rows = turns(1, 20);
    const renderWindow = createTranscriptRenderWindow();

    renderWindow.admit(rows, end, budget);

    expect(renderedIds(renderWindow, rows)).toHaveLength(20);
});
