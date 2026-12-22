import { chatMessageAuthoredContentMaxLength } from '@haus/api';
import { PromptInput } from '@heroui-pro/react';
import * as React from 'react';

export function DecisionTextAnswer({
    draft = '',
    onSend,
    placeholder,
}: {
    draft?: string;
    onSend: (text: string) => void;
    placeholder: string;
}) {
    const [text, setText] = React.useState(draft);
    const answer = text.trim();
    return (
        <PromptInput
            onSubmit={() => {
                if (answer) {
                    onSend(answer);
                }
            }}
            onValueChange={setText}
            size="md"
            status="ready"
            value={text}
        >
            <PromptInput.Shell>
                <PromptInput.Content>
                    <PromptInput.TextArea
                        aria-label={placeholder}
                        autoFocus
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
