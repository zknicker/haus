import type { Chat } from '@haus/api';

export function chatPlace(chat: Pick<Chat, 'kind' | 'name'>) {
    return chat.kind === 'channel' ? `#${chat.name ?? 'channel'}` : 'DM';
}
