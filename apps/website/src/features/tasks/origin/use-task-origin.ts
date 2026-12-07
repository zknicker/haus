import type { TaskOrigin } from '@haus/api';
import { useNavigate } from 'react-router-dom';
import { useAgentAppearances } from '../../../hooks/members/use-agents.ts';
import { useChatMessage } from '../../../hooks/servers/use-chat-message.ts';
import { useListedChat } from '../../../hooks/servers/use-chats.ts';
import { useHumanDirectory } from '../../../hooks/servers/use-human-directory.ts';
import { requestMessageReveal } from '../../../hooks/servers/use-pending-message-reveal.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { originAuthor, originPlace, type TaskOriginSummary } from './task-origin-model.ts';

export function useTaskOrigin(origin: TaskOrigin | null) {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const chatId = origin?.chatId ?? '';
    const entity = useChatMessage(server.id, chatId, origin?.messageId ?? '', {
        enabled: origin !== null,
    });
    const channel = useListedChat(server.id, chatId, origin !== null);
    const agents = useAgentAppearances(server.id);
    const humans = useHumanDirectory(server.id, { enabled: origin !== null });
    if (!(origin && entity)) {
        return null;
    }
    const { message } = entity;
    return {
        author: originAuthor(message.author, agents, humans),
        open: () => {
            requestMessageReveal(origin.chatId, { id: message.id, sequence: message.sequence });
            navigate(serverChatRoute(server.slug, origin.chatId));
        },
        place: originPlace(channel, agents),
    } satisfies TaskOriginSummary;
}
