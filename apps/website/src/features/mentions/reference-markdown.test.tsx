import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReferenceMarkdown } from './reference-markdown.tsx';

test('centers website links on the surrounding line like other references', () => {
    const markup = renderToStaticMarkup(
        <ReferenceMarkdown content="The [official docs](https://platform.openai.com/docs) confirm it." />
    );

    expect(markup).toMatch(/<a aria-label="Open [^"]+" class="[^"]*\balign-middle\b/);
    expect(markup).toContain('reference-chip');
});

test('renders a bare number reply as text, not an empty list item', () => {
    const markup = renderToStaticMarkup(<ReferenceMarkdown content="42." />);

    expect(markup).not.toContain('<ol');
    expect(markup).toContain('<p>42.</p>');
});

test('renders a fenced block on the shared compact code block', () => {
    const markup = renderToStaticMarkup(
        <ReferenceMarkdown content={'Run:\n\n```ts\nconst a = 1;\nconst b = 2;\n```'} />
    );

    expect(markup).toContain('code-block--compact');
    expect(markup).toContain('code-block--numbered');
    expect(markup).toMatch(/>TypeScript</);
    expect(markup).toContain('aria-label="Copy code"');
    expect(markup).not.toContain('<pre><div');
});

test('keeps inline code inline', () => {
    const markup = renderToStaticMarkup(<ReferenceMarkdown content="Use `bun test` here." />);

    expect(markup).not.toContain('code-block');
    expect(markup).toContain('bun test');
});

test('renders a link with an unknown scheme as its label text', () => {
    const markup = renderToStaticMarkup(
        <ReferenceMarkdown content={'See [Fix the draft](retired://caw_one) now.'} />
    );

    expect(markup).toContain('See Fix the draft now.');
    expect(markup).not.toContain('retired://');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('<a ');
});
