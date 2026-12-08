import type { AttachmentMetadata } from '@haus/api';
import { formatChatAttachmentSize } from '@heroui-pro/react';
import type { AttachmentImageSource } from '../../../hooks/servers/use-attachment-image.ts';
import {
    type ArtifactFileKind,
    artifactFileKind,
} from '../../artifacts/icons/artifact-file-kind.ts';

export interface MessageAttachmentItem {
    filename: string;
    id: string;
    kind: ArtifactFileKind;
    mediaType: string;
    sizeBytes: number;
    source: AttachmentImageSource;
}

export function hostedAttachmentItems(
    attachments: readonly AttachmentMetadata[],
    serverId: string
): MessageAttachmentItem[] {
    return attachments.map((attachment) => ({
        ...attachmentFacts(attachment),
        source: { attachmentId: attachment.id, kind: 'hosted', serverId },
    }));
}

export function localAttachmentItems(
    attachments: readonly (AttachmentMetadata & { file: File })[]
): MessageAttachmentItem[] {
    return attachments.map((attachment) => ({
        ...attachmentFacts(attachment),
        source: { file: attachment.file, kind: 'local', nonce: attachment.id },
    }));
}

export function describeAttachment(
    attachment: Pick<MessageAttachmentItem, 'filename' | 'mediaType' | 'sizeBytes'>
) {
    const label = attachmentFormatLabel(attachment.filename, attachment.mediaType);
    const size = formatChatAttachmentSize(attachment.sizeBytes);
    return label ? `${label} · ${size}` : size;
}

export function attachmentFormatLabel(filename: string, mediaType: string) {
    const extension = filename.match(extensionPattern)?.[1];
    if (extension) {
        return extension.toUpperCase();
    }
    const subtype = mediaType.split(';')[0]?.split('/')[1]?.trim() ?? '';
    return readableSubtypePattern.test(subtype) ? subtype.toUpperCase() : null;
}

function attachmentFacts(attachment: AttachmentMetadata) {
    return {
        filename: attachment.filename,
        id: attachment.id,
        kind: artifactFileKind({
            content_type: attachment.mediaType,
            filename: attachment.filename,
        }),
        mediaType: attachment.mediaType,
        sizeBytes: attachment.sizeBytes,
    };
}

const extensionPattern = /\.([a-z0-9]{1,5})$/iu;
const readableSubtypePattern = /^[a-z0-9]{2,5}$/u;
