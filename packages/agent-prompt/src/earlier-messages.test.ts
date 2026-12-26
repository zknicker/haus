import { expect, test } from 'bun:test';
import { formatEarlierMessages } from './earlier-messages.ts';

test('messages a summary shortened come back whole, oldest first, and not as new ones', () => {
    expect(formatEarlierMessages(['Use blue.\n', 'Ship it Friday.'])).toBe(
        [
            '<haus-earlier-messages>',
            'This conversation was just summarized to make room, and the summary shortens what people wrote. These are the latest messages you had received, word for word, oldest first. None of them is new. Carry on with the last one if its work is not finished.',
            '',
            '<message>',
            'Use blue.',
            '</message>',
            '',
            '<message>',
            'Ship it Friday.',
            '</message>',
            '</haus-earlier-messages>',
        ].join('\n')
    );
    expect(formatEarlierMessages([])).toBeNull();
});
