import { AGENT_CONVERSATION_STYLE_MAX_LENGTH } from '@haus/api';
import { Separator } from '@heroui/react';
import * as React from 'react';
import { CellError } from '../../../components/ui/cell-row.tsx';
import {
    useAgentConversationStyle,
    useUpdateAgentConversationStyle,
} from '../../../hooks/members/use-agent-conversation-style.ts';
import { ProseCell } from '../description-cell.tsx';
import { SignatureEmojiCell } from '../signature-emoji-field.tsx';

export type CaptainVoiceDraft = ReturnType<typeof useCaptainVoiceDraft>;

export function useCaptainVoiceDraft(serverId: string, agentId: string, enabled: boolean) {
    const stored = useAgentConversationStyle(serverId, agentId, enabled);
    const update = useUpdateAgentConversationStyle(serverId, agentId);
    const [styleEdit, setStyle] = React.useState<string | undefined>();
    const [emojiEdit, setEmoji] = React.useState<string | null | undefined>();
    const ready = stored.data !== undefined;
    const storedStyle = stored.data?.conversationStyle ?? '';
    const storedEmoji = stored.data?.signatureEmoji ?? null;
    const style = styleEdit ?? storedStyle;
    const emoji = emojiEdit === undefined ? storedEmoji : emojiEdit;
    const styleChanged = ready && style !== storedStyle;
    const emojiChanged = ready && emoji !== storedEmoji;

    return {
        changed: styleChanged || emojiChanged,
        emoji,
        error: update.error?.message,
        isPending: update.isPending,
        ready,
        save: () =>
            update.save({
                ...(styleChanged ? { conversationStyle: style } : {}),
                ...(emojiChanged ? { signatureEmoji: emoji } : {}),
            }),
        setEmoji,
        setStyle,
        style,
        withinLimits: style.trim().length <= AGENT_CONVERSATION_STYLE_MAX_LENGTH,
    };
}

export function CaptainVoiceCells({ draft }: { draft: CaptainVoiceDraft }) {
    if (!draft.ready) {
        return null;
    }
    return (
        <>
            <Separator />
            <ProseCell
                info="Adds a voice on top of the Captain's default personality. The Captain can also change this when you ask it to."
                label="Conversation style"
                max={AGENT_CONVERSATION_STYLE_MAX_LENGTH}
                onChange={draft.setStyle}
                placeholder="Default"
                value={draft.style}
            />
            <Separator />
            <SignatureEmojiCell onChange={draft.setEmoji} value={draft.emoji} />
            <CellError>{draft.error}</CellError>
        </>
    );
}
