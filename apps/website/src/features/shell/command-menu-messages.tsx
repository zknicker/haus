import type { Chat, ChatSearchResult } from '@haus/api';
import { Command } from '@heroui-pro/react';
import { ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useEffect, useMemo, useState } from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { useChatSearch } from '../../hooks/servers/use-chat-search.ts';
import { useChats } from '../../hooks/servers/use-chats.ts';
import { formatRelativeTime, truncate } from '../../lib/format.ts';
import { messagePreviewLine } from '../chats/message-preview-line.ts';
import { searchResultLabel } from '../servers/chat/chat-search-filters.tsx';
import { messageAuthor } from '../servers/chat/chat-search.tsx';
import { useCommandMenu } from './command-menu-provider.tsx';

const previewLimit = 5;

export function CommandMenuMessageResults({
    onOpenResult,
    onSeeAll,
    serverId,
}: {
    onOpenResult: (result: ChatSearchResult) => void;
    onSeeAll: (query: string) => void;
    serverId: string;
}) {
    const { close, query } = useCommandMenu();
    const settled = useSettledQuery(query);
    const search = useChatSearch(serverId, settled);
    const chats = useChats(serverId);
    const chatById = useMemo(
        () => new Map((chats.data ?? []).map((chat) => [chat.id, chat])),
        [chats.data]
    );
    const matches = (search.data ?? []).slice(0, previewLimit);

    if (settled.length === 0 || matches.length === 0) {
        return null;
    }

    return (
        <Command.Group heading="Messages">
            {matches.map((result) => (
                <MessageResult
                    chat={chatById.get(result.chatId)}
                    key={result.id}
                    onOpen={() => {
                        onOpenResult(result);
                        close();
                    }}
                    query={settled}
                    result={result}
                />
            ))}
            <Command.Item
                id="message:see-all"
                {...opensPlace}
                onAction={() => {
                    onSeeAll(settled);
                    close();
                }}
                textValue={`${settled} see all results`}
            >
                <Icon aria-hidden="true" icon={ArrowRight01Icon} />
                <span className="flex-1 truncate font-medium">
                    See all results for “{truncate(settled, 40)}”
                </span>
            </Command.Item>
        </Command.Group>
    );
}

function MessageResult({
    chat,
    onOpen,
    query,
    result,
}: {
    chat: Chat | undefined;
    onOpen: () => void;
    query: string;
    result: ChatSearchResult;
}) {
    const author = messageAuthor(result);
    const task = result.taskTitle === author.name ? null : result.taskTitle;
    const label = task ?? searchResultLabel(chat);

    return (
        <Command.Item
            id={`message:${result.id}`}
            {...opensPlace}
            onAction={onOpen}
            textValue={`${query} ${author.name} ${result.content}`}
        >
            <EntityAvatar name={author.name} size={20} src={author.avatarUrl} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">
                    {truncate(messagePreviewLine(result.content), 80)}
                </span>
                <span className="text-muted truncate text-sm">
                    {author.name}
                    {label ? ` · ${label}` : ''} · {formatRelativeTime(result.createdAt)}
                </span>
            </span>
        </Command.Item>
    );
}

function useSettledQuery(query: string) {
    const [settled, setSettled] = useState(query.trim());

    useEffect(() => {
        const timer = window.setTimeout(() => setSettled(query.trim()), 200);
        return () => window.clearTimeout(timer);
    }, [query]);

    return settled;
}
