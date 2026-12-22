import {
    readChatDraft,
    removeChatDraftAttachment,
    updateChatDraftContent,
} from '../servers/chat/chat-draft-store.ts';
import { forgetHomeRequests } from './home-request-id.ts';
import type { HomeAsk } from './home-send.ts';
import { forgetHomeUploads } from './home-uploads.ts';

const draftProjects = new Map<string, string>();

export function homeDraftKey(serverId: string) {
    return `server:${serverId}:home`;
}

export function keepHomeDraftProject(draftKey: string, projectId: string) {
    draftProjects.set(draftKey, projectId);
}

export function homeDraftProject(draftKey: string) {
    const { attachments, content } = readChatDraft(draftKey);
    const isEmpty = content.length === 0 && attachments.length === 0;
    return isEmpty ? null : (draftProjects.get(draftKey) ?? null);
}

export function settleHomeDraft(
    draftKey: string,
    sent: Pick<HomeAsk, 'attachments' | 'projectChatId' | 'text'>
) {
    forgetHomeRequests(draftKey);
    forgetHomeUploads(sent);
    for (const { nonce } of sent.attachments) {
        removeChatDraftAttachment(draftKey, nonce);
    }
    updateChatDraftContent(draftKey, (content) => typedSince(sent.text, content));
}

function typedSince(sent: string, content: string) {
    return content.startsWith(sent) ? content.slice(sent.length).trimStart() : content;
}
