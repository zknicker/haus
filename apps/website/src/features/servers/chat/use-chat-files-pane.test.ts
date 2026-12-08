import { expect, test } from 'bun:test';
import { routeChatFilesOpen } from './use-chat-files-pane.ts';

test('desktop opens a chat Attachments tab; the website opens the chat side panel', () => {
    const opened: string[] = [];
    const openPanel = () => opened.push('panel');

    routeChatFilesOpen('chat-1', {
        openFilesTab: (chatId) => opened.push(`tab:${chatId}`),
        openPanel,
    });
    routeChatFilesOpen('chat-1', { openFilesTab: undefined, openPanel });

    expect(opened).toEqual(['tab:chat-1', 'panel']);
});
