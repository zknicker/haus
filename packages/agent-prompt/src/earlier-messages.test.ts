import { expect, test } from 'bun:test';
import { formatCutRequest, formatEarlierMessages } from './earlier-messages.ts';

test('messages a summary shortened come back whole, oldest first, and not as new ones', () => {
    expect(formatEarlierMessages(['Use blue.\n', 'Ship it Friday.'], 'running')).toBe(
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
    expect(formatEarlierMessages(['Use blue.'], 'ended')).toContain(
        'None of them is new. The turns they started have ended.'
    );
    expect(formatEarlierMessages([], 'ended')).toBeNull();
});

test('a cut request comes back whole beside what the turn already did and wrote', () => {
    expect(formatCutRequest(['Deploy, then tell Ada.\n'], ['bash {"command":"deploy"}'])).toBe(
        [
            '<haus-cut-request>',
            'This conversation was just summarized to make room, and the summary shortens what people wrote. It cut off the end of what this turn was asked, so you finished without seeing all of it. Here it is word for word. It is not a new request.',
            '',
            '<message>',
            'Deploy, then tell Ada.',
            '</message>',
            '',
            'So far in this turn, oldest first, you did and wrote the following. All of it stands, so doing or writing any of it again would repeat it.',
            '- bash {"command":"deploy"}',
            '',
            'What is left is whatever the message asks for beyond that. If that is nothing, say so in a few words.',
            '</haus-cut-request>',
        ].join('\n')
    );
});
