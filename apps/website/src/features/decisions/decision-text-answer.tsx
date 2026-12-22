import { chatMessageAuthoredContentMaxLength } from '@haus/api';
import { PromptInput } from '@heroui-pro/react';
import { decisionDraftKey } from '../../hooks/decisions/use-answer-decision.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';

export function DecisionTextAnswer({
    autoFocus,
    decisionId,
    onSend,
    placeholder,
}: {
    autoFocus: boolean;
    decisionId: string;
    onSend: (text: string) => void;
    placeholder: string;
}) {
    const draft = useFieldDraft(decisionDraftKey(decisionId), '');
    const answer = draft.value.trim();
    return (
        <PromptInput
            onSubmit={() => {
                if (answer) {
                    onSend(answer);
                }
            }}
            onValueChange={draft.change}
            size="md"
            status="ready"
            value={draft.value}
        >
            <PromptInput.Shell>
                <PromptInput.Content>
                    <PromptInput.TextArea
                        aria-label={placeholder}
                        autoFocus={autoFocus}
                        maxLength={chatMessageAuthoredContentMaxLength}
                        placeholder={placeholder}
                    />
                </PromptInput.Content>
                <PromptInput.Toolbar>
                    <PromptInput.ToolbarEnd>
                        <PromptInput.Send aria-label="Send answer" isDisabled={!answer} />
                    </PromptInput.ToolbarEnd>
                </PromptInput.Toolbar>
            </PromptInput.Shell>
        </PromptInput>
    );
}
