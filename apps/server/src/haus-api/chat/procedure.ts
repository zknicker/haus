import { TRPCError } from '@trpc/server';
import { AttachmentAssociationError } from '../../attachments/message-attachments.ts';
import {
    ChannelDeniedError,
    ChannelMemberNotFoundError,
    ChannelNotFoundError,
    ChannelRefusalError,
} from '../../channels/channel-errors.ts';
import { RetiredCaptainChatSendError } from '../../chats/captain-chat.ts';
import {
    ChatAccessDeniedError,
    ChatArchivedError,
    ChatNotFoundError,
} from '../../chats/chat-access.ts';
import { ChatLaneRefusalError } from '../../chats/chat-lane-errors.ts';
import { DmPeerNotFoundError, InvalidDmPeerError } from '../../chats/ensure-dm.ts';
import { InvalidInlineReplyError } from '../../chats/reply-context.ts';
import { ChatMessageNotFoundError } from '../../chats/select-message-page.ts';
import { ChatNonceConflictError } from '../../chats/send-message.ts';
import { chatMissingError } from '../../realtime/refusal.ts';
import { memberProcedure } from '../server/procedure.ts';

export const chatProcedure = memberProcedure.use(async ({ next, type }) => {
    const result = await next();

    if (result.ok) {
        return result;
    }

    const { cause } = result.error;

    if (cause instanceof ChatAccessDeniedError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }

    if (cause instanceof ChatNotFoundError) {
        if (type === 'subscription') {
            throw chatMissingError(cause.message, cause);
        }
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    if (cause instanceof ChatMessageNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    if (cause instanceof ChatArchivedError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    if (cause instanceof ChatLaneRefusalError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }

    if (cause instanceof ChatNonceConflictError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    if (cause instanceof RetiredCaptainChatSendError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    if (cause instanceof AttachmentAssociationError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    if (cause instanceof DmPeerNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    if (cause instanceof InvalidDmPeerError) {
        throw new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
    }

    if (cause instanceof InvalidInlineReplyError) {
        throw new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
    }

    if (cause instanceof ChannelNotFoundError || cause instanceof ChannelMemberNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    if (cause instanceof ChannelDeniedError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }

    if (cause instanceof ChannelRefusalError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    throw result.error;
});
