import { PromptInput } from '@heroui-pro/react';
import { Attachment01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { ComposerAttachments } from '../servers/chat/composer-attachments.tsx';
import { ComposerDropOverlay } from '../servers/chat/composer-drop-overlay.tsx';
import { useComposerFileDrop } from '../servers/chat/composer-file-drop.ts';
import { pastedFiles } from '../servers/chat/composer-paste.ts';
import type { useChatDraft } from '../servers/chat/use-chat-draft.ts';

export function HomePrompt({
    canSend,
    draft,
    isPending,
    onFocus,
    onSend,
}: {
    canSend: boolean;
    draft: ReturnType<typeof useChatDraft>;
    isPending: boolean;
    onFocus: () => void;
    onSend: () => void;
}) {
    const { addAttachments, attachmentInput, attachments, content, updateContent } = draft;
    const attach = (files: File[]) => {
        addAttachments(files);
        onFocus();
    };
    const fileDrop = useComposerFileDrop({ disabled: isPending, onFiles: attach });
    return (
        <PromptInput
            onSubmit={() => {
                if (canSend) {
                    onSend();
                }
            }}
            onValueChange={updateContent}
            ref={fileDrop.anchorRef}
            size="sm"
            status={isPending ? 'submitted' : 'ready'}
            value={content}
        >
            <ComposerDropOverlay active={fileDrop.isFileDropActive} container={fileDrop.surface} />
            <PromptInput.Shell>
                <PromptInput.Content>
                    <ComposerAttachments
                        attachments={attachments}
                        onRemove={(nonce) => {
                            draft.removeAttachment(nonce);
                            onFocus();
                        }}
                    />
                    <PromptInput.TextArea
                        aria-label="Start a Task"
                        autoFocus
                        onPaste={(event) => {
                            const files = pastedFiles(event.clipboardData);
                            if (files.length > 0) {
                                event.preventDefault();
                                addAttachments(files);
                            }
                        }}
                        placeholder="Start a Task"
                    />
                </PromptInput.Content>
                <PromptInput.Toolbar
                    onClick={(event) => {
                        if (event.target === event.currentTarget) {
                            onFocus();
                        }
                    }}
                >
                    <PromptInput.ToolbarStart>
                        <input
                            className="sr-only"
                            multiple
                            onChange={(event) => {
                                attach(Array.from(event.target.files ?? []));
                                event.target.value = '';
                            }}
                            ref={attachmentInput}
                            tabIndex={-1}
                            type="file"
                        />
                        <PromptInput.Action
                            aria-label="Add attachments"
                            onPress={() => attachmentInput.current?.click()}
                            tooltip="Add attachments"
                        >
                            <Icon className="size-4" icon={Attachment01Icon} />
                        </PromptInput.Action>
                    </PromptInput.ToolbarStart>
                    <PromptInput.ToolbarEnd>
                        <PromptInput.Send aria-label="Send" isDisabled={!canSend} />
                    </PromptInput.ToolbarEnd>
                </PromptInput.Toolbar>
            </PromptInput.Shell>
        </PromptInput>
    );
}
