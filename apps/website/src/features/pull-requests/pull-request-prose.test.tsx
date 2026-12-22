import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { ImageLightboxDownload } from '../../components/chats/image-lightbox.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { PullRequestProse } from './pull-request-prose.tsx';

const picture = 'https://private-user-images.githubusercontent.com/1/2.png';

test('a private picture shows and opens large instead of leaving Haus', () => {
    const markup = render(
        `<p dir="auto"><a target="_blank" href="${picture}?jwt=one"><img src="${picture}?jwt=one" alt="Before" width="600"></a></p>`
    );

    expect(markup).toContain(`src="${picture}?jwt=one"`);
    expect(markup).toContain('aria-label="Open Before"');
    expect(markup).toContain('width="600"');
    expect(markup).not.toContain('<a ');
});

test('a badge keeps the link it was given', () => {
    const markup = render(
        '<a href="https://ci.example.com/run/1"><img src="https://ci.example.com/badge.svg" alt="ci"></a>'
    );

    expect(markup).toContain('href="https://ci.example.com/run/1"');
    expect(markup).not.toContain('<button');
});

test('code GitHub already colored is drawn by the code block a chat uses', () => {
    const markup = render(
        '<div class="highlight highlight-source-json"><pre class="notranslate">{<span class="pl-ent">"app"</span>:<span class="pl-c1">null</span>}</pre></div>'
    );

    expect(markup).toContain('code-block--compact');
    expect(markup).toContain('JSON');
    expect(markup).toContain('{&quot;app&quot;:null}');
    expect(markup).not.toContain('pl-ent');
});

test('scripts, handlers, frames and script links never reach the page', () => {
    const markup = render(
        [
            '<script>alert(1)</script>',
            `<img src="${picture}" onerror="alert(2)">`,
            '<iframe src="https://evil.test"></iframe>',
            '<a href="javascript:alert(3)">run</a>',
            '<video src="javascript:alert(4)" onplay="alert(5)"></video>',
            '<style>body{display:none}</style>',
        ].join('')
    );

    expect(markup).not.toContain('alert');
    expect(markup).not.toContain('<script');
    expect(markup).not.toContain('<iframe');
    expect(markup).not.toContain('<style');
    expect(markup).not.toContain('<a ');
    expect(markup).toContain('run');
});

test('media loads only from absolute https addresses, and never through a srcset', () => {
    const markup = render(
        [
            '<img src="/api/me" alt="same origin">',
            '<img src="//evil.test/a.png" alt="protocol relative">',
            '<img src="https:evil/b.png" alt="scheme relative">',
            '<img src="http://evil.test/c.png" alt="plain http">',
            '<picture><source srcset="https://evil.test/d.png"><source srcset="data:image/svg+xml,evil">',
            `<img src="${picture}?jwt=two" srcset="https://evil.test/e.png 2x" alt="kept"></picture>`,
            '<video src="//evil.test/f.mp4"></video>',
            '<video src="https://evil.test/g.mp4"></video>',
        ].join('')
    );

    expect(markup).not.toContain('evil');
    expect(markup).not.toContain('/api/me');
    expect(markup).not.toMatch(/srcset|<source|<picture/iu);
    expect(markup).toContain('alt="same origin"');
    expect(markup).toContain(`src="${picture}?jwt=two"`);
});

test('pictures never tell their host where they were opened', () => {
    const markup = render(
        `<img src="${picture}" alt="alone"><a href="${picture}"><img src="${picture}" alt="linked"></a>`
    );

    expect(markup.match(/<img /g)).toHaveLength(2);
    expect(markup.match(/<img [^>]*referrerPolicy="no-referrer"/giu)).toHaveLength(2);
});

test('downloading a picture leaves Haus where it is', () => {
    const markup = renderToStaticMarkup(
        <ImageLightboxDownload
            dataUrl={picture}
            download={{ filename: 'Before', kind: 'link' }}
            filename="Before"
        />
    );

    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
});

test('a recording plays in place', () => {
    const markup = render(
        '<video src="https://private-user-images.githubusercontent.com/1/2.mp4?jwt=one" controls="controls"></video>'
    );

    expect(markup).toContain(
        'src="https://private-user-images.githubusercontent.com/1/2.mp4?jwt=one"'
    );
    expect(markup).toContain('controls=""');
});

test('pull request links open in Haus and other links open outside it', () => {
    const markup = render(
        [
            '<a href="https://github.com/acme/api/pull/7">#7</a>',
            '<a href="https://github.com/acme/api/issues/8">#8</a>',
            '<a href="#user-content-intro">Intro</a>',
        ].join('')
    );

    expect(markup).toContain('href="/s/acme/pulls/acme/api/7"');
    expect(markup).toContain(
        '<a href="https://github.com/acme/api/issues/8" rel="noreferrer" target="_blank">'
    );
    expect(markup).not.toContain('user-content-intro');
});

function render(html: string) {
    return renderWithTrpc(
        <MemoryRouter initialEntries={['/s/acme/pulls/acme/api/42']}>
            <Routes>
                <Route
                    element={<Outlet context={{ server: { id: 'srv_1', slug: 'acme' } }} />}
                    path="/s/:slug"
                >
                    <Route
                        element={<PullRequestProse html={html} />}
                        path="pulls/:owner/:repo/:number"
                    />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}
