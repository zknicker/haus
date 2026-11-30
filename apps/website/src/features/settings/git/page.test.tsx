import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { GitSettings } from './page.tsx';

test('Git states what Captains commit and push as, with nothing to change', () => {
    const html = renderToStaticMarkup(
        <MemoryRouter initialEntries={['/s/haus/settings/git']}>
            <Routes>
                <Route element={<GitSettings />} path="/s/:slug/settings/git" />
            </Routes>
        </MemoryRouter>
    );

    expect(html).toContain('Captains');
    expect(html).toContain('haus/');
    expect(html).toContain('Haus bot, requester co-author');
    expect(html).toContain('Haus GitHub App');
    expect(html).not.toContain('Coming soon');
    expect(html).not.toContain('Workers');
    expect(html).not.toMatch(/<input|role="switch"|data-slot="select"/u);
    expect(html).not.toContain('<button');
    expect(html).toContain('Each Captain works on its own branch under this prefix.');
    expect(html).toMatch(/<a[^>]*href="\/s\/haus\/settings\/repos"/u);
    expect(html).toMatch(/<a[^>]*href="\/s\/haus\/settings\/github"/u);
});
