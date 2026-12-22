import type { ComposerAttachment } from '../servers/chat/chat-draft-attachments.ts';
import { readChatDraft, takeChatDraftForSend } from '../servers/chat/chat-draft-store.ts';

const requestIds = new Map<string, string>();
const uploadedIds = new Map<string, string>();

export function homeDraftKey(serverId: string) {
    return `server:${serverId}:home`;
}

export function homeRequestId(draftKey: string) {
    const requestId = requestIds.get(draftKey) ?? crypto.randomUUID();
    requestIds.set(draftKey, requestId);
    return requestId;
}

export async function uploadHomeAttachment(
    projectChatId: string,
    attachment: ComposerAttachment,
    upload: (input: { file: File; nonce: string }) => Promise<{ id: string }>
) {
    const nonce = `${projectChatId}:${attachment.nonce}`;
    const uploadedId =
        uploadedIds.get(nonce) ?? (await upload({ file: attachment.file, nonce })).id;
    uploadedIds.set(nonce, uploadedId);
    return uploadedId;
}

export function settleHomeDraft(
    draftKey: string,
    sent: { attachments: readonly ComposerAttachment[]; projectChatId: string; text: string }
) {
    requestIds.delete(draftKey);
    const draft = readChatDraft(draftKey);
    const sentNonces = new Set(sent.attachments.map((attachment) => attachment.nonce));
    for (const nonce of sentNonces) {
        uploadedIds.delete(`${sent.projectChatId}:${nonce}`);
    }
    if (
        draft.content === sent.text &&
        draft.attachments.every((attachment) => sentNonces.has(attachment.nonce))
    ) {
        takeChatDraftForSend(draftKey);
    }
}
