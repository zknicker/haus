import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConnectionChipsSection } from './connection-chips-section.tsx';

const suite = {
    connected: true,
    preset: 'merchbase' as const,
    tools: ['rankwrangler_product'],
    url: 'https://mcp.merchbase.co/mcp',
};

test('MerchBase says it adds product chips, beside an inert sample product chip', () => {
    const markup = renderToStaticMarkup(<ConnectionChipsSection connection={suite} />);

    expect(markup).toContain('In chat');
    expect(markup).toContain('Product chips');
    expect(markup).toContain(
        'Amazon ASINs and product links in chat become product chips with a preview.'
    );
    expect(markup).toMatch(
        /<span class="text-base" inert="">.*aria-label="Open Pumpkin Patch Tee on Amazon".*reference-chip--product/
    );
});

test('a connection that adds no chips has no In chat section', () => {
    expect(
        renderToStaticMarkup(<ConnectionChipsSection connection={{ ...suite, tools: [] }} />)
    ).toBe('');
    expect(
        renderToStaticMarkup(<ConnectionChipsSection connection={{ ...suite, connected: false }} />)
    ).toBe('');
});
