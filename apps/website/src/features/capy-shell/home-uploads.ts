import type { ComposerAttachment } from '../servers/chat/chat-draft-attachments.ts';
import type { HomeAsk } from './home-send.ts';

interface HomeUpload {
    attachmentId: Promise<string>;
    takenBy: null | string;
}

const uploads = new Map<string, HomeUpload>();

export function uploadHomeAttachment(
    ask: Pick<HomeAsk, 'projectChatId' | 'requestId'>,
    attachment: ComposerAttachment,
    upload: (input: { file: File; nonce: string }) => Promise<{ id: string }>
) {
    const key = uploadKey(ask.projectChatId, attachment);
    const known = uploads.get(key);
    if (known && (known.takenBy === null || known.takenBy === ask.requestId)) {
        return known.attachmentId;
    }
    const nonce = known ? `${key}:${ask.requestId}` : key;
    const attachmentId = upload({ file: attachment.file, nonce }).then(({ id }) => id);
    uploads.set(key, { attachmentId, takenBy: null });
    attachmentId.catch(() => {
        if (known) {
            uploads.set(key, known);
        } else {
            uploads.delete(key);
        }
    });
    return attachmentId;
}

export function markHomeUploadsTaken(
    ask: Pick<HomeAsk, 'attachments' | 'projectChatId' | 'requestId'>
) {
    for (const attachment of ask.attachments) {
        const key = uploadKey(ask.projectChatId, attachment);
        const known = uploads.get(key);
        if (known) {
            uploads.set(key, { ...known, takenBy: ask.requestId });
        }
    }
}

export function forgetHomeUploads(ask: Pick<HomeAsk, 'attachments' | 'projectChatId'>) {
    for (const attachment of ask.attachments) {
        uploads.delete(uploadKey(ask.projectChatId, attachment));
    }
}

function uploadKey(projectChatId: string, attachment: ComposerAttachment) {
    return `${projectChatId}:${attachment.nonce}`;
}
