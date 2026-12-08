import type {
    AttachmentMetadata,
    ChatMessage,
    MessageBody,
    MessageBodyKind,
    MessageCause,
} from '@haus/api';
import { avatarUrlFor } from '../avatars/avatar-url.ts';

interface StoredChatMessage {
    authorAgentId: string | null;
    authorUserId: string | null;
    bodyKind: MessageBodyKind;
    chatId: string;
    content: string;
    createdAt: Date;
    id: string;
    nonce: string;
    replyRootMessageId?: string | null;
    replyToMessageId?: string | null;
    runId: string | null;
    sequence: number;
    serverId: string;
    sessionGeneration: number | null;
}

export interface StoredChatMessageAuthorProfile {
    avatarUrl: string | null;
    deleted: boolean;
    description: string | null;
    displayName: string;
}

export interface StoredChatMessageAuthorRow {
    authorAgentDisplayName: string | null;
    authorAgentId: string | null;
    authorUserDisplayName: string | null;
    authorUserId: string | null;
}

export interface StoredChatMessageAuthorProfileRow extends StoredChatMessageAuthorRow {
    authorAgentAvatarId: string | null;
    authorAgentDescription: string | null;
    authorAgentRetiredAt: Date | null;
    authorUserAvatarId: string | null;
    authorUserDescription: string | null;
    authorUserRevokedAt: Date | null;
}

export function readStoredAuthorIdentity(
    message: StoredChatMessageAuthorRow
): { displayName: string; kind: 'agent' | 'human' } | undefined {
    if (message.authorAgentId && message.authorAgentDisplayName) {
        return { displayName: message.authorAgentDisplayName, kind: 'agent' };
    }
    if (message.authorUserId) {
        return {
            displayName: message.authorUserDisplayName ?? `Human ${message.authorUserId.slice(-6)}`,
            kind: 'human',
        };
    }
    return undefined;
}

export function readStoredAuthor(
    message: Pick<StoredChatMessageAuthorProfileRow, 'authorAgentAvatarId' | 'authorUserAvatarId'> &
        StoredChatMessageAuthorRow
):
    | { avatarId: string | null; displayName: string; id: string; kind: 'agent' | 'human' }
    | undefined {
    const identity = readStoredAuthorIdentity(message);
    if (identity?.kind === 'agent' && message.authorAgentId) {
        return { ...identity, avatarId: message.authorAgentAvatarId, id: message.authorAgentId };
    }
    if (identity?.kind === 'human' && message.authorUserId) {
        return { ...identity, avatarId: message.authorUserAvatarId, id: message.authorUserId };
    }
    return undefined;
}

export function readStoredAuthorProfile(
    message: StoredChatMessageAuthorProfileRow
): StoredChatMessageAuthorProfile | undefined {
    const identity = readStoredAuthorIdentity(message);
    if (!identity) {
        return undefined;
    }
    if (identity.kind === 'agent') {
        return {
            avatarUrl: avatarUrlFor(message.authorAgentAvatarId),
            deleted: message.authorAgentRetiredAt !== null,
            description: message.authorAgentDescription,
            displayName: identity.displayName,
        };
    }
    return {
        avatarUrl: avatarUrlFor(message.authorUserAvatarId),
        deleted: message.authorUserRevokedAt !== null,
        description: message.authorUserDescription,
        displayName: identity.displayName,
    };
}

export interface StoredChatMessageRelations {
    attachments?: AttachmentMetadata[];
    authorProfile?: StoredChatMessageAuthorProfile;
    body?: MessageBody;
    cause?: MessageCause;
    driveCitations?: ChatMessage['driveCitations'];
    imageGenerations?: ChatMessage['imageGenerations'];
    reactions?: ChatMessage['reactions'];
    reply?: ChatMessage['reply'];
    taskLinks?: ChatMessage['taskLinks'];
}

export function toChatMessage(
    message: StoredChatMessage,
    related: StoredChatMessageRelations = {}
): ChatMessage {
    const {
        attachments = [],
        authorProfile,
        body,
        cause,
        driveCitations = [],
        imageGenerations = [],
        reactions = [],
        reply = null,
        taskLinks = [],
    } = related;
    return {
        attachments,
        author: readAuthor(message, authorProfile),
        body: readBody(message, body),
        ...(cause ? { cause } : {}),
        chatId: message.chatId,
        content: message.content,
        createdAt: message.createdAt.toISOString(),
        driveCitations,
        id: message.id,
        imageGenerations,
        nonce: message.nonce,
        runId: message.runId,
        reactions,
        reply,
        sequence: message.sequence,
        serverId: message.serverId,
        sessionGeneration: message.sessionGeneration,
        taskLinks,
    };
}

function readBody(message: StoredChatMessage, body: MessageBody | undefined): MessageBody {
    if (message.bodyKind === 'text') {
        return { kind: 'text' };
    }
    if (body?.kind !== message.bodyKind) {
        throw new Error(`Message ${message.id} has no ${message.bodyKind} record to project.`);
    }
    return body;
}

function readAuthor(
    message: StoredChatMessage,
    profile?: StoredChatMessageAuthorProfile
): ChatMessage['author'] {
    if (message.authorAgentId !== null) {
        return { agentId: message.authorAgentId, kind: 'agent', profile };
    }
    if (message.authorUserId === null) {
        throw new Error('A Chat message must have an explicit author.');
    }
    return { kind: 'human', profile, userId: message.authorUserId };
}
