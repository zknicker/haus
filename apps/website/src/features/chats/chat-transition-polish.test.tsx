import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TranscriptMessageBlock } from './chat-transcript-message-block.tsx';

test('chat messages arrive at full weight with no entrance motion', () => {
    for (const from of ['user', 'assistant'] as const) {
        const markup = renderToStaticMarkup(
            <TranscriptMessageBlock from={from}>Hello</TranscriptMessageBlock>
        );

        expect(markup).not.toContain('opacity:0');
        expect(markup).not.toContain('transform');
        expect(markup).not.toContain('style=');
    }
});

test('chat message prose renders in a bubble on its sender side', () => {
    const assistant = renderToStaticMarkup(
        <TranscriptMessageBlock from="assistant">Done</TranscriptMessageBlock>
    );
    const user = renderToStaticMarkup(
        <TranscriptMessageBlock from="user">Done</TranscriptMessageBlock>
    );

    for (const markup of [assistant, user]) {
        expect(markup).toContain('chat-message__bubble transcript-bubble');
        expect(markup).toContain('data-slot="chat-message-content"');
        expect(markup).toContain('transcript-bubble-row');
    }
    expect(assistant).toContain('data-from="assistant"');
    expect(assistant).toContain('items-start');
    expect(user).toContain('data-from="user"');
    expect(user).toContain('items-end');
});

test('chat message keeps a shrinkable column so long tokens can wrap', () => {
    const longToken = `{"client_secret":"${'x'.repeat(256)}"}`;

    for (const from of ['user', 'assistant'] as const) {
        const markup = renderToStaticMarkup(
            <TranscriptMessageBlock from={from}>{longToken}</TranscriptMessageBlock>
        );

        expect(markup).toContain('min-w-0');
        expect(markup).toContain('data-slot="chat-message-content"');
    }
});
