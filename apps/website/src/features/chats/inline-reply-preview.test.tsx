import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { InlineReplyQuote, replyCaption } from './inline-reply-preview.tsx';

const humanParent = {
    author: {
        kind: 'human' as const,
        profile: { avatarUrl: null, deleted: false, description: null, displayName: 'Zach' },
        userId: 'usr_zach',
    },
    content: 'Please ship this today',
    createdAt: '2026-08-22T12:00:00.000Z',
    id: 'msg_parent',
    sequence: 4,
};
const agentAuthor = { agentId: 'blippy', kind: 'agent' as const, profile: undefined };

test('the reply opens with a caption and a faded copy of its parent that jumps to it', () => {
    const markup = renderToStaticMarkup(
        <InlineReplyQuote
            caption="Tiny replied to Zach"
            onPress={() => undefined}
            reference={humanParent}
        />
    );

    expect(markup).toContain('Tiny replied to Zach');
    expect(markup).toMatch(
        /class="transcript-reply-quote__parent"[^>]*data-inline-reply-preview=""/
    );
    expect(markup).toContain('Please ship this today');
    expect(markup).toContain('Jump to Zach&#x27;s message');
    expect(markup.indexOf('replied to')).toBeLessThan(markup.indexOf('Please ship this today'));
});

test('the caption speaks from the viewer, DM-style', () => {
    expect(replyCaption({ name: 'Zach', self: true }, agentAuthor, 'usr_zach')).toBe(
        'You replied to blippy'
    );
    expect(replyCaption({ name: 'Tiny', self: false }, humanParent.author, 'usr_zach')).toBe(
        'Tiny replied to you'
    );
    expect(replyCaption({ name: 'Tiny', self: false }, humanParent.author, 'usr_ana')).toBe(
        'Tiny replied to Zach'
    );
    expect(replyCaption({ name: 'Zach', self: true }, humanParent.author, 'usr_zach')).toBe(
        'You replied to yourself'
    );
});
