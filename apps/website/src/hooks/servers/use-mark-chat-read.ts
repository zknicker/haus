import type { Chat } from '@haus/api';

export function withChatRead(chats: readonly Chat[], chatId: string): Chat[] {
    return chats.map((chat) => (chat.id === chatId ? { ...chat, unreadCount: 0 } : chat));
}
