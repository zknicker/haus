export interface ComposerStop {
    readonly isStopping: boolean;
    readonly onStop: () => void;
}

interface ComposerSendInput {
    readonly hasPayload: boolean;
    readonly stop: ComposerStop | null;
}

export function readComposerSendAction(input: ComposerSendInput) {
    if (input.stop?.isStopping) {
        return 'stopping' as const;
    }
    const action: 'send' | 'stop' = input.stop && !input.hasPayload ? 'stop' : 'send';
    return action;
}

export function canSubmitComposer(input: ComposerSendInput) {
    return input.hasPayload && readComposerSendAction(input) === 'send';
}
