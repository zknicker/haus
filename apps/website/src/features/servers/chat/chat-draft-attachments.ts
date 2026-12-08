import {
    attachmentMediaTypeSniffBytes,
    extensionMediaType,
    inferAttachmentMediaType,
    isGenericMediaType,
    normalizeMediaType,
} from '@haus/api';

export interface ComposerAttachment {
    file: File;
    mediaType: string;
    nonce: string;
}

export function createComposerAttachment(file: File): ComposerAttachment {
    return {
        file,
        mediaType: isGenericMediaType(file.type)
            ? (extensionMediaType(file.name) ?? '')
            : normalizeMediaType(file.type),
        nonce: crypto.randomUUID(),
    };
}

export function needsComposerAttachmentSniff(attachment: ComposerAttachment) {
    return isGenericMediaType(attachment.file.type);
}

export async function sniffComposerAttachmentType(file: File): Promise<string> {
    const head = new Uint8Array(await file.slice(0, attachmentMediaTypeSniffBytes).arrayBuffer());
    return inferAttachmentMediaType(file.name, head);
}
