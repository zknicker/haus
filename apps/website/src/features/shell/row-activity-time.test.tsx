import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { RowActivityTime } from './row-activity-time.tsx';

test('a row shows its last activity compactly, and keeps the column without any', () => {
    const sixteenMinutesAgo = new Date(Date.now() - 16 * 60_000).toISOString();
    const html = renderToStaticMarkup(<RowActivityTime value={sixteenMinutesAgo} />);
    expect(html).toContain('row-activity-time');
    expect(html).toContain(`dateTime="${sixteenMinutesAgo}"`);
    expect(html).toContain('>16m</time>');

    const twoWeeksAgo = new Date(Date.now() - 15 * 24 * 60 * 60_000).toISOString();
    expect(renderToStaticMarkup(<RowActivityTime value={twoWeeksAgo} />)).toContain('>2w</time>');

    const empty = renderToStaticMarkup(<RowActivityTime value={null} />);
    expect(empty).toContain('row-activity-time');
    expect(empty).not.toContain('<time');
});
