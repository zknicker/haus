import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { InlineReplyPreview } from './inline-reply-preview.tsx';

test('inline reply preview exposes the quoted parent and jump label', () => {
    const markup = renderToStaticMarkup(
        <InlineReplyPreview
            onPress={() => undefined}
            reference={{
                author: {
                    kind: 'human',
                    profile: {
                        avatarUrl: null,
                        deleted: false,
                        description: null,
                        displayName: 'Zach',
                    },
                    userId: 'usr_zach',
                },
                content: 'Please ship this today',
                createdAt: '2026-08-22T12:00:00.000Z',
                id: 'msg_parent',
                sequence: 4,
            }}
        />
    );

    expect(markup).toContain('data-inline-reply-preview');
    expect(markup).toContain('Zach');
    expect(markup).not.toContain('Replying to');
    expect(markup).toContain('Please ship this today');
    expect(markup).toContain('Jump to Zach&#x27;s message');
    // The shared context-line geometry, with the neutral elbow a reply draws.
    expect(markup).toContain('data-turn-context-line');
    expect(markup).toContain('data-turn-context-elbow');
    expect(markup).toContain('border-separator');
});

test('a reply to a Decision quotes its question, not the mention fallback', () => {
    const markup = renderToStaticMarkup(
        <InlineReplyPreview
            onPress={() => undefined}
            reference={{
                author: { agentId: 'agt_orbit', kind: 'agent' },
                content: '[@Zach](user://usr_zach) Roll back the hoodie price?',
                createdAt: '2026-08-22T12:00:00.000Z',
                decision: { question: 'Roll back the hoodie price?' },
                id: 'msg_decision',
                sequence: 5,
            }}
        />
    );

    expect(markup).toContain('Decision · Roll back the hoodie price?');
    expect(markup).not.toContain('@Zach');
});
