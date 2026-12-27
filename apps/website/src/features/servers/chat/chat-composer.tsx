import type { Chat } from '@haus/api';
import { PromptInput } from '@heroui-pro/react';
import { Attachment01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useAgentAppearances } from '../../../hooks/members/use-agents.ts';
import { useChatMessageSend } from '../../../hooks/servers/use-chat-message-send.ts';
import { useUploadServerAttachment } from '../../../hooks/servers/use-upload-server-attachment.ts';
import {
    MentionComposerEditor,
    MentionComposerPicker,
    useServerMentionComposer,
} from '../../mentions/use-mention-composer.tsx';
import {
    hasChatComposerPayload,
    resolveChatComposerPlaceholder,
} from './chat-composer-presentation.ts';
import { ChatComposerRecovery } from './chat-composer-recovery.tsx';
import { discardFailedChatDraft, restoreFailedChatDraft } from './chat-draft-store.ts';
import { ChatInlineReplyReference, type ChatInlineReplyTarget } from './chat-inline-reply.tsx';
import { ComposerAttachments } from './composer-attachments.tsx';
import { ComposerDropOverlay } from './composer-drop-overlay.tsx';
import { ComposerError } from './composer-error.tsx';
import { useComposerFileDrop } from './composer-file-drop.ts';
import { pastedFiles } from './composer-paste.ts';
import {
    type ComposerStop,
    canSubmitComposer,
    readComposerSendAction,
} from './composer-send-action.ts';
import { type ChatComposerTarget, submitChatComposer } from './submit-chat-composer.ts';
import { useAddAndSend } from './use-add-and-send.ts';
import { useChatComposerCommands } from './use-chat-composer-commands.ts';
import { useChatDraft } from './use-chat-draft.ts';
import { useCompactComposerLayout } from './use-compact-composer-layout.ts';

export interface ChatComposerHandle {
    focus: () => void;
}

export function ServerChatComposer({
    autoFocus = true,
    channel,
    chatId,
    chatName,
    draftKey,
    inlineReply,
    onMaterialized,
    onInlineReplyCancel,
    onInlineReplySent,
    onSend,
    pendingChatId,
    placeholder,
    ref,
    serverId,
    status,
    stop = null,
    target,
}: {
    autoFocus?: boolean;
    channel?: Chat;
    chatId?: string;
    chatName: string;
    draftKey: string;
    inlineReply?: ChatInlineReplyTarget | null;
    onMaterialized?: (chatId: string) => void;
    onInlineReplyCancel?: () => void;
    onInlineReplySent?: (messageId: string) => void;
    onSend?: () => void;
    pendingChatId?: string;
    placeholder?: string;
    ref?: React.Ref<ChatComposerHandle>;
    serverId: string;
    status?: React.ReactNode;
    stop?: ComposerStop | null;
    target: ChatComposerTarget;
}) {
    const agentList = useAgentAppearances(serverId);
    const {
        addAttachments,
        attachmentError,
        attachmentInput,
        attachments,
        clearAttachmentError,
        content: draft,
        failed: failedDrafts,
        mentions,
        removeAttachment,
        updateContent,
        updateMentions,
    } = useChatDraft(draftKey);
    const { editorSlotRef, isExpanded } = useCompactComposerLayout({
        content: draft,
        isForcedExpanded: attachments.length > 0,
    });
    const mentionableAgentIds = React.useMemo(
        () => agentList.map((agent) => agent.id),
        [agentList]
    );
    const mentionComposer = useServerMentionComposer({
        agents: agentList,
        channel,
        chatTarget: target,
        content: draft,
        mentions,
        mentionableAgentIds,
        onMentionsChange: updateMentions,
        onSubmit: () => {
            void handleSubmit();
        },
        onTextChange: updateContent,
        serverId,
    });

    const fileDrop = useComposerFileDrop({
        disabled: target.kind !== 'chat',
        onFiles: addAttachments,
    });
    const send = useChatMessageSend();
    const upload = useUploadServerAttachment();

    React.useImperativeHandle(ref, () => ({ focus: mentionComposer.focusTextEditor }));
    useChatComposerCommands({
        agents: agentList,
        chatId,
        focusOnReveal: autoFocus,
        focusTextEditor: mentionComposer.focusTextEditor,
        insertMention: mentionComposer.handleMentionSelect,
        updateContent,
    });

    const { addAndSend, error: addError } = useAddAndSend({
        channel,
        draft: { content: draft, mentions },
        refused: send.error?.data?.chatLane?.code === 'MENTION_OUTSIDE_CHANNEL',
        submit: handleSubmit,
    });
    const hasPayload = hasChatComposerPayload({
        attachmentCount: attachments.length,
        content: draft,
    });
    const canSubmit = canSubmitComposer({ hasPayload, stop });
    const sendAction = readComposerSendAction({ hasPayload, stop });
    const sendDisabled = sendAction === 'send' ? !canSubmit : sendAction === 'stopping';

    async function handleSubmit() {
        if (!canSubmit) {
            return;
        }
        await submitChatComposer({
            attachmentInput,
            chatId,
            clearAttachmentError,
            draftKey,
            focusTextEditor: mentionComposer.focusTextEditor,
            inlineReply,
            onMaterialized,
            onInlineReplySent,
            onSend,
            pendingChatId,
            send,
            serverId,
            target,
            upload,
        });
    }

    return (
        <div className="chat-composer-dock" ref={fileDrop.anchorRef}>
            <ComposerDropOverlay active={fileDrop.isFileDropActive} container={fileDrop.surface} />
            <ChatComposerRecovery
                drafts={failedDrafts}
                onDiscard={(id) => discardFailedChatDraft(draftKey, id)}
                onRestore={(id) => {
                    restoreFailedChatDraft(draftKey, id);
                    requestAnimationFrame(mentionComposer.focusTextEditor);
                }}
            />
            {status ? <div aria-hidden="true" className="h-8 shrink-0" /> : null}
            <PromptInput
                data-expanded={isExpanded || undefined}
                data-replying={Boolean(inlineReply) || undefined}
                layout="compact"
                lockInputOnRun={false}
                onStop={stop?.onStop}
                onSubmit={() => {
                    void handleSubmit();
                }}
                status={sendAction === 'send' ? 'ready' : 'streaming'}
                value={draft}
                variant="primary"
            >
                <div
                    className="absolute inset-x-0 bottom-full flex flex-col"
                    data-slot="chat-composer-stack"
                >
                    {status}
                    <ChatInlineReplyReference
                        onCancel={onInlineReplyCancel ?? (() => undefined)}
                        target={inlineReply ?? null}
                    />
                </div>
                <PromptInput.Shell onMouseDown={handleShellMouseDown}>
                    <PromptInput.Content>
                        <ComposerAttachments
                            attachments={attachments}
                            onRemove={(nonce) => {
                                removeAttachment(nonce);
                                mentionComposer.focusTextEditor();
                            }}
                        />
                        <div
                            className="chat-composer-editor prompt-input__textarea"
                            onPasteCapture={(event) => {
                                const files =
                                    target.kind === 'chat' ? pastedFiles(event.clipboardData) : [];
                                if (files.length > 0) {
                                    event.preventDefault();
                                    addAttachments(files);
                                }
                            }}
                            ref={editorSlotRef}
                        >
                            <MentionComposerEditor
                                ariaLabel={`Message ${chatName}`}
                                autoFocus={autoFocus}
                                composer={mentionComposer}
                                key={draftKey}
                                name="chat-message"
                                placeholder={resolveChatComposerPlaceholder(placeholder)}
                            />
                        </div>
                    </PromptInput.Content>
                    <PromptInput.Toolbar>
                        <PromptInput.ToolbarStart>
                            {target.kind === 'chat' ? (
                                <input
                                    className="sr-only"
                                    multiple
                                    onChange={(event) => {
                                        const files = Array.from(event.target.files ?? []);
                                        addAttachments(files);
                                    }}
                                    ref={attachmentInput}
                                    type="file"
                                />
                            ) : null}
                            {target.kind === 'chat' ? (
                                <PromptInput.Action
                                    aria-label="Add attachments"
                                    onPress={() => attachmentInput.current?.click()}
                                    tooltip="Add attachments"
                                >
                                    <Icon className="size-4" icon={Attachment01Icon} />
                                </PromptInput.Action>
                            ) : null}
                        </PromptInput.ToolbarStart>
                        <PromptInput.ToolbarEnd>
                            <PromptInput.Send
                                aria-label={sendAction === 'send' ? 'Send' : 'Stop'}
                                isDisabled={sendDisabled}
                            />
                        </PromptInput.ToolbarEnd>
                    </PromptInput.Toolbar>
                </PromptInput.Shell>
                <MentionComposerPicker composer={mentionComposer} />
            </PromptInput>
            <ComposerError
                addAndSend={addAndSend}
                messages={[
                    attachmentError,
                    upload.error?.message,
                    addError?.message,
                    send.error?.message,
                ]}
            />
        </div>
    );

    function handleShellMouseDown(event: React.MouseEvent<HTMLDivElement>) {
        const target = event.target as HTMLElement;

        if (
            target.closest(
                'button, a, input, select, textarea, [contenteditable], [role="button"], [role="switch"]'
            )
        ) {
            return;
        }

        event.preventDefault();
        mentionComposer.focusTextEditor();
    }
}
