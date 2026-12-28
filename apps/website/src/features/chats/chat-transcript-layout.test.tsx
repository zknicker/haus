import { expect, test } from 'bun:test';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
    MessageScroller,
    MessageScrollerProvider,
    MessageScrollerViewport,
} from '../../components/chats/message-scroller.tsx';
import { DevModeProvider } from '../../components/dev-mode-provider.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import type { TranscriptRow } from './chat-transcript-model.ts';
import type { TranscriptRenderContextValue } from './chat-transcript-render-context.tsx';
import { ChatTranscriptPresentation } from './chat-transcript.tsx';
import type { TranscriptActor } from './transcript-contract.ts';

test('Agents sit at the start edge and the viewer at the end edge, each in a bubble', () => {
    const markup = renderTranscript([viewerRow('message-0', 0), agentRow('message-1', 1)], {
        ownerAgentId: 'tiny',
    });
    const [userTurn = '', agentTurn = ''] = markup.split('data-side="start"');

    expect(userTurn).toMatch(
        /data-bubble-tone="self"[^>]*data-side="end"[^>]*style="--transcript-tint:#14b8a6"/
    );
    expect(userTurn).toContain('data-slot="chat-message-user"');
    expect(userTurn).not.toContain('>Zach<');
    expect(agentTurn).toContain('style="--transcript-tint:#14b8a6;--captain-ink:light-dark(');
    expect(agentTurn).toMatch(/transcript-turn-name[^>]*>Tiny</);
    expect(agentTurn).toMatch(
        /class="transcript-bubble-row"><div class="transcript-bubble-row__avatar">/
    );
    expect(markup.match(/class="chat-message__bubble transcript-bubble"/g)).toHaveLength(2);
});

test('a Task chat sets its Agent as prose with no avatar or name, and keeps the viewer bubble', () => {
    const markup = renderTranscript([viewerRow('message-0', 0), agentRow('message-1', 1)], {
        conversationLayout: {
            agentMessages: 'prose',
            showAgentIdentity: true,
            showHumanIdentity: true,
        },
        ownerAgentId: 'tiny',
    });
    const [userTurn = '', agentTurn = ''] = markup.split('data-side="start"');

    expect(userTurn).toContain('data-bubble-tone="self"');
    expect(markup).toContain('data-bubble-tone="prose"');
    expect(agentTurn).toContain('Message message-1');
    expect(agentTurn).not.toContain('transcript-turn-name');
    expect(agentTurn).not.toContain('transcript-bubble-row__avatar');
    expect(agentTurn).not.toContain('>Tiny<');
});

test('a Captain writing into a Task chat keeps its name, avatar and bubble', () => {
    const markup = renderTranscript([{ ...agentRow('message-0', 0), actor: captain }], {
        conversationLayout: {
            agentMessages: 'prose',
            showAgentIdentity: true,
            showHumanIdentity: true,
        },
        ownerAgentId: 'tiny',
    });

    expect(markup).toContain('data-bubble-tone="agent"');
    expect(markup).not.toContain('data-bubble-tone="prose"');
    expect(markup).toContain('transcript-turn-name');
    expect(markup).toContain('transcript-bubble-row__avatar');
});

test('what another Captain sent reads as an outlined, folded bubble that leads back to its chat', () => {
    const sent = agentRow('message-0', 0);
    const markup = renderTranscript(
        [
            {
                ...sent,
                actor: captain,
                message: {
                    ...sent.message,
                    sentFrom: { chatId: 'cht_blippy', messageId: 'msg_question' },
                },
            },
            agentRow('message-1', 1),
        ],
        { betweenCaptains: true, ownerAgentId: 'tiny' }
    );
    const [, aside = '', own = ''] = markup.split('data-side="start"');

    expect(markup.match(/data-bubble-tone="[a-z]+"/g)).toEqual([
        'data-bubble-tone="aside"',
        'data-bubble-tone="agent"',
    ]);
    expect(aside).toContain('transcript-bubble-row__avatar');
    expect(aside).toMatch(
        /href="\/s\/dev\/chats\/cht_blippy\?message=msg_question"[^>]*>.*to Tiny/
    );
    expect(aside).toContain('data-folded="true"');
    expect(own).not.toContain('data-folded');
});

const captain = { id: 'blippy', kind: 'agent' } as const;

test('outside an Agent-owned chat the viewer bubbles keep the theme accent', () => {
    const markup = renderTranscript([viewerRow('message-0', 0)]);

    expect(markup).toContain('data-bubble-tone="self"');
    expect(markup).not.toContain('--transcript-tint');
});

test('the hover pill reads reactions, a divider, Copy, then Reply, with no more menu', () => {
    const markup = renderTranscript([viewerRow('msg_hover', 0)], {
        onSelectInlineReply: () => undefined,
    });
    const pill = markup.slice(markup.indexOf('data-turn-actions'));
    const order = [
        'React with 👍',
        'React with 💯',
        'data-orientation="vertical"',
        'aria-label="Copy"',
        'aria-label="Reply"',
    ].map((needle) => pill.indexOf(needle));

    expect(order.every((index) => index > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(markup).not.toContain('More actions');
    expect(markup).not.toContain('Add reaction');
});

test('a Task chat has no hover pill, time or reactions on either side', () => {
    const markup = renderTranscript([viewerRow('message-0', 0), agentRow('message-1', 1)], {
        onSelectInlineReply: () => undefined,
        turnActions: false,
    });

    expect(markup).not.toMatch(/data-turn-actions|transcript-hover-time|React with|Reply/);
});

test('a same-author follow-up stacks under the previous bubble without a name', () => {
    const markup = renderTranscript([agentRow('a', 0), agentRow('b', 1)]);

    expect(markup.match(/transcript-turn-name/g)).toHaveLength(1);
    expect(markup.match(/class="chat-message__bubble transcript-bubble"/g)).toHaveLength(2);
});

test('every reply stacks a caption and its faded parent above its bubble, adjacent or not', () => {
    const parent = agentRow('msg_parent', 0);
    const adjacent = renderTranscript(
        [parent, { ...viewerRow('msg_reply', 1), message: replyMessage('msg_reply', 1) }],
        { onOpenInlineReply: () => undefined }
    );
    const apart = renderTranscript(
        [
            parent,
            agentRow('msg_between', 1),
            { ...viewerRow('msg_reply', 2), message: replyMessage('msg_reply', 2) },
        ],
        { onOpenInlineReply: () => undefined }
    );

    for (const markup of [adjacent, apart]) {
        expect(markup).toContain('You replied to tiny');
        expect(markup).toMatch(
            /<div class="transcript-reply-quote">[^]*data-inline-reply-preview=""[^]*data-slot="chat-message-user"[^]*class="transcript-bubble-row"/
        );
        expect(markup.match(/data-inline-reply-preview=""/g)).toHaveLength(1);
    }
});

function replyMessage(id: string, minute: number) {
    const parent = {
        author: { agentId: 'tiny', kind: 'agent' as const, profile: undefined },
        content: 'Message msg_parent',
        createdAt: '2026-07-01T18:00:00.000Z',
        id: 'msg_parent',
        sequence: 1,
    };

    return {
        ...viewerRow(id, minute).message,
        reply: { parent, parentMessageId: 'msg_parent', root: parent, rootMessageId: 'msg_parent' },
    };
}

function viewerRow(id: string, minute: number) {
    return {
        actor: { id: 'usr_zach', kind: 'participant' },
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            content: 'How is it going?',
            id,
            sender: 'Zach',
            senderType: 'user',
            sourceSessionKey: '',
            timestamp: `2026-07-01T18:0${String(minute)}:00.000Z`,
        },
    } satisfies TranscriptRow;
}

function agentRow(id: string, minute: number) {
    return {
        actor: { id: 'tiny', kind: 'agent' },
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            content: `Message ${id}`,
            hausAgentId: 'tiny',
            id,
            metadata: { runtime: { runId: `run-${id}` } },
            sender: 'Tiny',
            senderType: 'agent',
            sourceSessionId: null,
            sourceSessionKey: 'agent:tiny:session-1',
            timestamp: `2026-07-01T18:0${String(minute)}:00.000Z`,
        },
    } satisfies TranscriptRow;
}

function resolveActorProfile(actor: TranscriptActor) {
    const agent = actor?.kind === 'agent';

    return {
        availability: { kind: 'none' },
        avatarUrl: null,
        color: agent ? '#14b8a6' : null,
        deleted: false,
        id: actor?.id ?? '',
        isSelf: !agent,
        kind: agent ? 'agent' : 'participant',
        name: agent ? 'Tiny' : 'Zach',
    } as const;
}

function renderTranscript(
    rows: TranscriptRow[],
    overrides: Partial<TranscriptRenderContextValue> = {}
) {
    const context = {
        canRequestMention: true,
        conversationLayout: { showAgentIdentity: true, showHumanIdentity: true },
        defaultOpenWorkGroups: false,
        flashMessageId: null,
        hiddenCount: 0,
        onToggleReaction: () => undefined,
        openAgentProfile: () => undefined,
        repliedRunIds: new Set<string>(),
        resolveActorProfile,
        viewerUserId: 'usr_zach',
        ...overrides,
    } satisfies TranscriptRenderContextValue;

    return renderWithTrpc(
        <MemoryRouter initialEntries={['/s/dev']}>
            <Routes>
                <Route
                    path="/s/:slug"
                    element={
                        <DevModeProvider>
                            <MessageScrollerProvider>
                                <MessageScroller>
                                    <MessageScrollerViewport>
                                        <ChatTranscriptPresentation
                                            renderContext={context}
                                            rows={rows}
                                        />
                                    </MessageScrollerViewport>
                                </MessageScroller>
                            </MessageScrollerProvider>
                        </DevModeProvider>
                    }
                />
            </Routes>
        </MemoryRouter>
    );
}
