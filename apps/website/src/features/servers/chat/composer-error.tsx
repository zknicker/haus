import { Button } from '@heroui/react';

export function ComposerError({
    addAndSend,
    messages,
}: {
    addAndSend: (() => Promise<void>) | null;
    messages: readonly (string | null | undefined)[];
}) {
    const message = messages.find(Boolean);
    if (!message) {
        return null;
    }
    return (
        <div className="mt-2 flex items-center gap-3">
            <p className="text-danger text-sm">{message}</p>
            {addAndSend ? (
                <Button onPress={() => void addAndSend()} size="sm" variant="secondary">
                    Add and send
                </Button>
            ) : null}
        </div>
    );
}
