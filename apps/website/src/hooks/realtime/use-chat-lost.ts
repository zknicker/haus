import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { subscribeChatPurges } from '../../lib/targeted-read-coalescer.ts';

export function useChatLost(serverId: string | undefined, chatId: string | undefined): boolean {
    const queryClient = useQueryClient();
    const key = chatId === undefined ? null : `${serverId ?? ''}\u0000${chatId}`;
    const [lost, setLost] = React.useState<string | null>(null);
    React.useEffect(
        () =>
            subscribeChatPurges(queryClient, (scope) => {
                if (scope.serverId === serverId && scope.chatId === chatId) {
                    setLost(key);
                }
            }),
        [chatId, key, queryClient, serverId]
    );
    return key !== null && lost === key;
}
