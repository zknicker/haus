import { afterEach, expect, test } from 'bun:test';
import type { ChatSendInput } from '@haus/api';
import { getTaskDelivery, setTaskDelivery } from '../../../hooks/tasks/task-delivery-preference.ts';
import { taskChatTarget } from './chat-composer-variants.tsx';
import {
    chatDraftKey,
    resetChatDraftsForTest,
    updateChatDraftContent,
} from './chat-draft-store.ts';
import { submitChatComposer } from './submit-chat-composer.ts';

const draftKey = chatDraftKey('srv_delivery', 'cht_delivery');

afterEach(() => {
    resetChatDraftsForTest();
    setTaskDelivery('steer');
});

test('a Task composer sends with the delivery the person set', async () => {
    expect(await sendToTask('Keep going')).toMatchObject({ delivery: 'steer' });

    setTaskDelivery('interrupt');
    expect(await sendToTask('Stop and look at this')).toMatchObject({ delivery: 'interrupt' });

    setTaskDelivery('queue');
    expect(await sendToTask('After this turn')).toMatchObject({ delivery: 'queue' });
});

async function sendToTask(content: string) {
    updateChatDraftContent(draftKey, content);
    const sent: ChatSendInput[] = [];
    await submitChatComposer({
        attachmentInput: { current: null },
        chatId: 'cht_delivery',
        clearAttachmentError: () => undefined,
        draftKey,
        focusTextEditor: () => undefined,
        send: {
            mutateAsync: async (input: ChatSendInput) => {
                sent.push(input);
                return { message: { chatId: 'cht_delivery', id: 'msg_sent' } };
            },
        } as never,
        serverId: 'srv_delivery',
        target: taskChatTarget('cht_delivery', getTaskDelivery()),
        upload: { mutateAsync: async () => ({ id: 'unused' }) } as never,
    });
    return sent[0];
}
