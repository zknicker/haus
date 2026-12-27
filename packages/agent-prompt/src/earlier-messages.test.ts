import { expect, test } from 'bun:test';
import { formatCutRequest, formatEarlierMessages, formatSummarized } from './earlier-messages.ts';

test('messages a summary shortened before a turn come back whole, and not as new ones', () => {
    expect(formatEarlierMessages(['Use blue.\n', 'Ship it Friday.'])).toBe(
        [
            '<haus-earlier-messages>',
            'This conversation was just summarized to make room, and the summary shortens what people wrote. These are the ones it shortened, word for word, oldest first. None of them is new. The turns they started have ended.',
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

test('a running turn hears that its summary holds, and gets back only what was cut', () => {
    const none = formatSummarized({ done: null, earlier: [], ofTurn: [] });
    expect(none).toContain('is done, and the work goes on from the point it reached.');
    expect(none).not.toContain('<message>');
    const lost = formatSummarized({
        done: { leftOut: 3, lines: ['read a.txt, lines 1-9'] },
        earlier: [],
        ofTurn: [],
    });
    expect(none).not.toContain('its own record');
    expect(lost).toContain(
        '\n- (3 earlier entries left out for room)\n- read a.txt, lines 1-9\n</haus-summarized>'
    );
    const both = formatSummarized({ done: null, earlier: ['Use blue.'], ofTurn: ['Paint it.'] });
    expect(both).toContain('Those turns have ended.\n\n<message>\nUse blue.');
    expect(both).toContain('not a new one.\n\n<message>\nPaint it.');
});

test('a cut request comes back whole beside what the turn already did and wrote', () => {
    expect(
        formatCutRequest(['Deploy, then tell Ada.\n'], {
            leftOut: 0,
            lines: ['bash {"command":"deploy"}'],
        })
    ).toBe(
        [
            '<haus-cut-request>',
            'This conversation was just summarized to make room, and the summary shortens what people wrote. It cut off the end of what this turn was asked, so you finished without seeing all of it. Here it is word for word. It is not a new request.',
            '',
            '<message>',
            'Deploy, then tell Ada.',
            '</message>',
            '',
            'So far in this turn, oldest first, you did and wrote the following. Whatever is not marked failed stands, so doing or writing it again would repeat it.',
            '- bash {"command":"deploy"}',
            '',
            'What is left is whatever the message asks for beyond that. If that is nothing, say so in a few words.',
            '</haus-cut-request>',
        ].join('\n')
    );
});
