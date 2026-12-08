import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    hostedAttachmentImageQuery,
    localAttachmentImageQuery,
    watchAttachmentImageRevocation,
} from './attachment-image.ts';

export type AttachmentImageSource =
    | { attachmentId: string; kind: 'hosted'; serverId: string }
    | { file: Blob; kind: 'local'; nonce: string };

export function useAttachmentImage(source: AttachmentImageSource, { enabled = true } = {}) {
    const queryClient = useQueryClient();
    watchAttachmentImageRevocation(queryClient);
    const query = useQuery<{ height: number; url: string; width: number }, Error>({
        ...(source.kind === 'hosted'
            ? hostedAttachmentImageQuery(source)
            : localAttachmentImageQuery(source)),
        enabled,
    });

    return { failed: query.isError, image: query.data ?? null };
}
