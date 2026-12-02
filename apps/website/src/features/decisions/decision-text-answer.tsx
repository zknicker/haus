import { chatMessageAuthoredContentMaxLength } from '@haus/api';
import { PromptInput } from '@heroui-pro/react';
import * as React from 'react';

export function DecisionTextAnswer({
    isPending,
    onSend,
    placeholder,
}: {
    isPending: boolean;
    onSend: (text: string) => void;
    placeholder: string;
}) {
    const [text, setText] = React.useState('');
    const answer = text.trim();
    return (
        <PromptInput
            onSubmit={() => {
                if (answer && !isPending) {
                    onSend(answer);
                }
            }}
            onValueChange={setText}
            size="sm"
            status={isPending ? 'submitted' : 'ready'}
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
                        <PromptInput.Send
                            aria-label="Send answer"
                            isDisabled={!answer || isPending}
                        />
                    </PromptInput.ToolbarEnd>
                </PromptInput.Toolbar>
            </PromptInput.Shell>
        </PromptInput>
    );
}
