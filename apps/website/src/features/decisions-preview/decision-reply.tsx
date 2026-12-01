import { PromptInput } from '@heroui-pro/react';
import * as React from 'react';
import { HomeModelPicker, useHomeModels } from '../capy-shell/home-session-pickers.tsx';
import { useServerContext } from '../servers/server-context.ts';

export function DecisionReply({
    autoFocus = false,
    isWorking = false,
    onSend,
    placeholder,
}: {
    autoFocus?: boolean;
    isWorking?: boolean;
    onSend: (text: string) => void;
    placeholder: string;
}) {
    const { server } = useServerContext();
    const [text, setText] = React.useState('');
    const [modelId, setModelId] = React.useState<string | null>(null);
    const { fallback, models } = useHomeModels(server.id);
    const model = models.find((entry) => entry.id === modelId) ?? fallback;
    const reply = text.trim();
    return (
        <PromptInput
            onSubmit={() => {
                if (reply) {
                    onSend(reply);
                    setText('');
                }
            }}
            onValueChange={setText}
            size="sm"
            status={isWorking ? 'streaming' : 'ready'}
            value={text}
        >
            <PromptInput.Shell>
                <PromptInput.Content>
                    <PromptInput.TextArea
                        aria-label={placeholder}
                        autoFocus={autoFocus}
                        placeholder={placeholder}
                    />
                </PromptInput.Content>
                <PromptInput.Toolbar>
                    <PromptInput.ToolbarStart>
                        <HomeModelPicker model={model} models={models} onChange={setModelId} />
                    </PromptInput.ToolbarStart>
                    <PromptInput.ToolbarEnd>
                        <PromptInput.Send aria-label="Send" isDisabled={!(reply || isWorking)} />
                    </PromptInput.ToolbarEnd>
                </PromptInput.Toolbar>
            </PromptInput.Shell>
        </PromptInput>
    );
}
