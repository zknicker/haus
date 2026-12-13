import type { UpdateAgentConversationStyleInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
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
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.updateConversationStyle.useMutation({
        onSuccess: () => utils.agent.conversationStyle.invalidate({ agentId, serverId }),
    });

    return {
        ...mutation,
        save: (change: AgentConversationStyleChange) =>
            mutation.mutateAsync({
                agentId,
                serverId,
                ...(change.conversationStyle === undefined
                    ? {}
                    : { conversationStyle: change.conversationStyle?.trim() || null }),
                ...(change.signatureEmoji === undefined
                    ? {}
                    : { signatureEmoji: change.signatureEmoji }),
            }),
    };
}
