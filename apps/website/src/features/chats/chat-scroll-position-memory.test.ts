import { expect, test } from 'bun:test';
import { resumeChatScroll } from './chat-scroll-position-memory.tsx';

test('a focus event keeps the saved end position until the document is visible', () => {
    const hidden = resumeChatScroll({ atEnd: true, shown: true, visibility: 'hidden' });
    expect(hidden).toEqual({ atEnd: true, scrollToEnd: false });
    expect(resumeChatScroll({ atEnd: hidden.atEnd, shown: true, visibility: 'visible' })).toEqual({
        atEnd: null,
        scrollToEnd: true,
    });
});

test('restoring focus respects history reading and views that are still hidden', () => {
    expect(resumeChatScroll({ atEnd: false, shown: true, visibility: 'visible' })).toEqual({
        atEnd: null,
        scrollToEnd: false,
    });
    expect(resumeChatScroll({ atEnd: true, shown: false, visibility: 'visible' })).toEqual({
        atEnd: null,
        scrollToEnd: false,
    });
});
