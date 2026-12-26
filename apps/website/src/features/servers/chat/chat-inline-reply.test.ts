import { afterEach, expect, test } from 'bun:test';
import type { ChatMessage, ChatSendInput } from '@haus/api';
import {
    chatDraftKey,
    readChatDraftState,
    forgetChatDrafts,
    updateChatDraftContent,
} from './chat-draft-store.ts';
import { toChatInlineReplyTarget } from './chat-inline-reply.tsx';
import { submitChatComposer } from './submit-chat-composer.ts';

const draftKey = chatDraftKey('srv_inline', 'cht_inline');

afterEach(() => {
    forgetChatDrafts();
});

test('selecting a reply keeps the direct parent and existing chain root', () => {
    const root = reference('msg_root', 1, 'The root message');
    const parent: ChatMessage = {
        ...message('msg_parent', 2),
        reply: {
            parent: reference('msg_parent_parent', 1, 'Earlier parent'),
            parentMessageId: 'msg_parent_parent',
            root,
            rootMessageId: root.id,
        },
    };

    const target = toChatInlineReplyTarget(parent);

    expect(target.messageId).toBe(parent.id);
    expect(target.parent.id).toBe(parent.id);
    expect(target.parent.content).toBe(parent.content);
    expect(target.root).toBe(root);
});

test('selecting a Decision carries its question for the reply banner', () => {
    const decision: ChatMessage = {
        ...message('msg_decision', 3),
        body: {
            decision: {
                addresseeUserId: 'usr_inline',
                askerAgentId: 'agt_orbit',
                chatId: 'cht_inline',
                createdAt: '2026-08-22T12:00:00.000Z',
                dueAt: null,
                evidence: 'ROAS fell after the change.',
                id: 'dcs_1234567890abcdef',
                messageId: 'msg_decision',
                options: ['Roll back', 'Hold'],
                question: 'Roll back the price?',
                recommendedIndex: 0,
                status: 'open',
            },
            kind: 'decision',
        },
    };

    expect(toChatInlineReplyTarget(decision).parent.decision).toEqual({
        question: 'Roll back the price?',
    });
    expect(toChatInlineReplyTarget(message('msg_plain', 4)).parent).not.toHaveProperty('decision');
});

test('inline reply sends only the selected parent id and clears after success', async () => {
    updateChatDraftContent(draftKey, 'A response');
    const target = toChatInlineReplyTarget(message('msg_parent', 2));
    const sent: unknown[] = [];
    let cleared = 0;
    let clearedMessageId: string | null = null;

    await submitChatComposer({
        attachmentInput: { current: null },
        chatId: 'cht_inline',
        clearAttachmentError: () => undefined,
        draftKey,
        focusTextEditor: () => undefined,
        inlineReply: target,
        onInlineReplySent: (messageId) => {
            cleared += 1;
            clearedMessageId = messageId;
        },
        send: {
            mutateAsync: async (input: ChatSendInput) => {
                sent.push(input);
                return {
                    message: { chatId: 'cht_inline', id: 'msg_reply' },
                };
            },
        } as never,
        serverId: 'srv_inline',
        target: { chatId: 'cht_inline', kind: 'chat' },
        upload: { mutateAsync: async () => ({ id: 'unused' }) } as never,
    });

    expect(sent[0]).toMatchObject({ replyToMessageId: 'msg_parent' });
    expect(cleared).toBe(1);
    expect(clearedMessageId ?? 'missing').toBe('msg_parent');
});

test('a failed inline send keeps the selection callback untouched for retry', async () => {
    updateChatDraftContent(draftKey, 'Try this again');
    const target = toChatInlineReplyTarget(message('msg_parent', 2));
    let cleared = 0;

    await submitChatComposer({
        attachmentInput: { current: null },
        chatId: 'cht_inline',
        clearAttachmentError: () => undefined,
        draftKey,
        focusTextEditor: () => undefined,
        inlineReply: target,
        onInlineReplySent: () => {
            cleared += 1;
        },
        send: {
            mutateAsync: async (_input: ChatSendInput) => {
                throw new Error('offline');
            },
        } as never,
        serverId: 'srv_inline',
        target: { chatId: 'cht_inline', kind: 'chat' },
        upload: { mutateAsync: async () => ({ id: 'unused' }) } as never,
    });

    expect(cleared).toBe(0);
    expect(readChatDraftState(draftKey).draft.content).toBe('Try this again');
});

function message(id: string, sequence: number) {
    return {
        attachments: [],
        author: { kind: 'human', userId: 'usr_inline' },
        body: { kind: 'text' },
        channelPosts: [],
        chatId: 'cht_inline',
        imageGenerations: [],
        driveCitations: [],
        content: `Message ${id}`,
        createdAt: '2026-08-22T12:00:00.000Z',
        id,
        nonce: `nonce_${id}`,
        reactions: [],
        reply: null,
        runId: null,
        sequence,
        serverId: 'srv_inline',
        sessionGeneration: null,
        taskLinks: [],
    } satisfies ChatMessage;
}

function reference(id: string, sequence: number, content: string) {
    return {
        author: { kind: 'human' as const, userId: 'usr_inline' },
        content,
        createdAt: '2026-08-22T12:00:00.000Z',
        id,
        sequence,
    };
}
