import type { UpdateAgentConversationStyleInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';

export type AgentConversationStyleChange = Pick<
    UpdateAgentConversationStyleInput,
    'conversationStyle' | 'signatureEmoji'
>;

export function useAgentConversationStyle(serverId: string, agentId: string, enabled: boolean) {
    return hausTrpc.agent.conversationStyle.useQuery(
        { agentId, serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
}

export function useUpdateAgentConversationStyle(serverId: string, agentId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        save: ({ conversationStyle, signatureEmoji }: AgentConversationStyleChange) => {
            const change = {
                ...(conversationStyle === undefined
                    ? {}
                    : { conversationStyle: conversationStyle?.trim() || null }),
                ...(signatureEmoji === undefined ? {} : { signatureEmoji }),
            };
            return savedOrThrow(
                write({
                    field: 'conversationStyle',
                    record: `agent:${agentId}`,
                    send: () =>
                        client.agent.updateConversationStyle.mutate({
                            agentId,
                            serverId,
                            ...change,
                        }),
                    shows: [
                        shown(
                            hausTrpc.agent.conversationStyle,
                            { agentId, serverId },
                            (current) => ({ ...current, ...change })
                        ),
                    ],
                })
            );
        },
    };
}
