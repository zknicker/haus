import { expect, mock, test } from 'bun:test';
import { routeChatFilesOpen } from './use-chat-files-pane.ts';

test('desktop opens a chat’s Attachments as its own page, not the chat side panel', () => {
    const openFilesPage = mock((_chatId: string) => undefined);
    const openPanel = mock(() => undefined);

    routeChatFilesOpen('chat-1', { openFilesPage, openPanel });

    expect(openFilesPage).toHaveBeenCalledWith('chat-1');
    expect(openPanel).not.toHaveBeenCalled();
});

test('the website opens Attachments in the chat side panel', () => {
    const openPanel = mock(() => undefined);

    routeChatFilesOpen('chat-1', { openFilesPage: undefined, openPanel });

    expect(openPanel).toHaveBeenCalledTimes(1);
});
