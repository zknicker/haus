import { toast } from '@heroui/react';
import { decisionActions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';

export function announceAnswer(decision: Decision, answer: string, onUndo: () => void) {
    const toastId = toast(`Sent to ${decision.captain}`, {
        actionProps: {
            children: 'Undo',
            onPress: () => {
                decisionActions.reopen(decision.id);
                onUndo();
                toast.close(toastId);
            },
            variant: 'tertiary',
        },
        description: answer,
    });
}
