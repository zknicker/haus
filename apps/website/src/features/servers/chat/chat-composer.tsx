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
import { useComposerFileDrop } from './composer-file-drop.ts';
import { pastedFiles } from './composer-paste.ts';
import {
    type ComposerStop,
    canSubmitComposer,
    readComposerSendAction,
} from './composer-send-action.ts';
import { type ChatComposerTarget, submitChatComposer } from './submit-chat-composer.ts';
import { useChatComposerCommands } from './use-chat-composer-commands.ts';
import { useChatDraft } from './use-chat-draft.ts';
import { useCompactComposerLayout } from './use-compact-composer-layout.ts';

/** What a host can ask of a mounted composer: to take focus, as R does in the Inbox. */
export interface ChatComposerHandle {
    focus: () => void;
}

export function ServerChatComposer({
    autoFocus = true,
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
    /** Focus on mount and on a kept view's reveal; an Inbox row passes false and focuses via `ref`. */
    autoFocus?: boolean;
    chatId?: string;
    chatName: string;
    draftKey: string;
    inlineReply?: ChatInlineReplyTarget | null;
    onMaterialized?: (chatId: string) => void;
    onInlineReplyCancel?: () => void;
    onInlineReplySent?: (messageId: string) => void;
    onSend?: () => void;
    /**
     * The transcript that shows this composer's sends while they are in flight.
     * A chat renders its own id.
     */
    pendingChatId?: string;
    placeholder?: string;
    ref?: React.Ref<ChatComposerHandle>;
    serverId: string;
    /** The typing row; the composer reserves its height above the shell. */
    status?: React.ReactNode;
    stop?: ComposerStop | null;
    target: ChatComposerTarget;
}) {
    // Mentions read who each Agent is, never its availability.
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
        chatTarget: target,
        content: draft,
        initialMentions: mentions,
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

    const errorMessage = attachmentError ?? upload.error?.message ?? send.error?.message;
    const hasPayload = hasChatComposerPayload({
        attachmentCount: attachments.length,
        content: draft,
    });
    const canSubmit = canSubmitComposer({ hasPayload, stop });
    const sendAction = readComposerSendAction({ hasPayload, stop });
    const sendDisabled = sendAction === 'send' ? !canSubmit : sendAction === 'stopping';

    // Sending is optimistic: the draft leaves the editor immediately and the
    // transcript's pending row carries it, so nothing here waits on a round
    // trip. A failed send becomes a recoverable draft without replacing newer work.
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
                {/* One stack grows up from the shell over the transcript's
                    clearance: the reply bar joins the editor, and typing
                    rides above it, so neither covers the other. It stays
                    transparent; the footer surface measures it into the
                    clearance, and the transcript's fade and blur soften
                    whatever scrolls behind it. */}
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
                        {/* The mention editor occupies PromptInput's textarea
                            slot so compact and expanded layouts stay stock. */}
                        <div
                            className="chat-composer-editor prompt-input__textarea"
                            // Capture, so a pasted image attaches before the editor inserts anything.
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
                                mentions={mentions}
                                name="chat-message"
                                placeholder={resolveChatComposerPlaceholder(chatName, placeholder)}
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
                {/* The picker opens above the composer, so it sits outside the
                    shell, which clips its overflow. */}
                <MentionComposerPicker composer={mentionComposer} />
            </PromptInput>
            {errorMessage ? <p className="text-danger mt-2 text-sm">{errorMessage}</p> : null}
        </div>
    );

    // Clicking inert composer space focuses the editor, which the shell cannot
    // do itself because the mention editor replaces its textarea.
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
