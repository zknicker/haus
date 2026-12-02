import type { ChatMessage } from '@haus/api';
import { useAttachmentDownload } from '../../hooks/servers/use-attachment-download.ts';
import { hostedAttachmentItems } from '../servers/chat/attachment-view.ts';
import { MessageAttachments } from '../servers/chat/message-attachments.tsx';

export function DecisionMedia({
    message,
}: {
    message: Pick<ChatMessage, 'attachments' | 'serverId'>;
}) {
    const download = useAttachmentDownload();
    if (message.attachments.length === 0) {
        return null;
    }
    return (
        <MessageAttachments
            attachments={hostedAttachmentItems(message.attachments, message.serverId)}
            downloadDisabled={download.isPending}
            onDownload={(attachment) =>
                download.mutate({
                    attachmentId: attachment.id,
                    filename: attachment.filename,
                    serverId: message.serverId,
                })
            }
        />
    );
}
