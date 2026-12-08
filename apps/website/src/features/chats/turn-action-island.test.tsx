import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TranscriptMessageBlock } from './chat-transcript-message-block.tsx';
import { TurnActionIsland, TurnActionsSlotProvider } from './turn-action-island.tsx';

test('only the anchored bubble mounts the hover actions, after its bubble', () => {
    const markup = renderToStaticMarkup(
        <TurnActionsSlotProvider anchorMessageId="msg_2" island={<span data-island="" />}>
            <TranscriptMessageBlock from="user" messageId="msg_1">
                First
            </TranscriptMessageBlock>
            <TranscriptMessageBlock from="user" messageId="msg_2">
                Second
            </TranscriptMessageBlock>
        </TurnActionsSlotProvider>
    );

    expect(markup.match(/data-island=""/g)).toHaveLength(1);
    expect(markup.indexOf('Second')).toBeLessThan(markup.indexOf('data-island'));
    expect(markup.indexOf('First')).toBeLessThan(markup.indexOf('Second'));
    expect(markup).toMatch(/class="transcript-bubble-row__island"><span data-island=""/);
});

test('the pill floats on the overlay surface and the time sits under the bubble', () => {
    const markup = renderToStaticMarkup(
        <TurnActionIsland timestamp="2026-12-04T12:46:00.000Z">
            <button type="button">Reply</button>
        </TurnActionIsland>
    );

    expect(markup).toContain('bg-overlay');
    expect(markup).toContain('p-[3px]');
    expect(markup).toMatch(/<time class="[^"]*transcript-hover-time/);
});
