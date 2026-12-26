import type { Chat } from '@haus/api';
import { Button } from '@heroui/react';
import { useChannelMembers } from '../../../hooks/servers/use-channel-members.ts';

export function JoinChannelBar({ chat, viewerUserId }: { chat: Chat; viewerUserId: string }) {
    const { add, error } = useChannelMembers('inline');

    return (
        <div className="flex flex-col items-center gap-2 px-9 pb-4">
            {error ? (
                <p className="text-danger text-sm" role="alert">
                    {error.message}
                </p>
            ) : null}
            <Button onPress={() => void add(chat, { agentIds: [], userIds: [viewerUserId] })}>
                Join channel
            </Button>
        </div>
    );
}
