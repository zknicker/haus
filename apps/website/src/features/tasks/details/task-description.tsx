import type { TaskDetail } from '@haus/api';
import { useNavigate } from 'react-router-dom';
import { ReferenceMarkdown } from '../../mentions/reference-markdown.tsx';
import { readReferenceMentions } from '../../mentions/reference-mentions.ts';
import { useReferenceDirectory } from '../../mentions/use-reference-directory.ts';
import { useChatReferenceActivation } from '../../servers/chat/use-chat-reference-activation.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';

type DescribedTask = Pick<
    TaskDetail,
    'description' | 'descriptionContent' | 'descriptionTaskLinks' | 'id' | 'serverId' | 'version'
>;

export function DescriptionBody({ task }: { task: DescribedTask }) {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const directory = useReferenceDirectory(task.serverId);
    const activateReference = useChatReferenceActivation((chatId) =>
        navigate(serverChatRoute(server.slug, chatId))
    );
    const mentions = readReferenceMentions(
        task.descriptionContent,
        task.descriptionTaskLinks,
        directory
    );

    return (
        <ReferenceMarkdown
            content={task.descriptionContent}
            mentions={mentions}
            onReferenceActivate={activateReference}
            previewReferences
            serverId={task.serverId}
        />
    );
}
