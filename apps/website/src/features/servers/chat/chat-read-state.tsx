import { useChatRead } from '../../../hooks/servers/use-chat-read.ts';
import { useVisibleChatSequence, type VisibleChatSequence } from './use-visible-chat-sequence.ts';

export function ChatReadState({
    chatId,
    enabled,
    serverId,
    visibleSequence,
}: {
    chatId: string | undefined;
    enabled: boolean;
    serverId: string | undefined;
    visibleSequence: VisibleChatSequence;
}) {
    const sequence = useVisibleChatSequence(visibleSequence);
    const read = useChatRead({
        chatId,
        enabled,
        sequence: chatId === undefined ? undefined : sequence,
        serverId,
    });
    const readSequence = read.data?.sequence;
    return (
        <span className="sr-only" data-testid="read-state">
            {readSequence ? `Read through ${readSequence}` : ''}
        </span>
    );
}
