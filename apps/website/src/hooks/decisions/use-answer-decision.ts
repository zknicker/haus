import type { Decision, DecisionAnswer } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';

export type DecisionAnswerFailure = 'closed' | 'denied' | 'failed' | 'gone' | 'invalid';

export function useAnswerDecision(serverId: string) {
    const coalescer = useTargetedReadCoalescer();
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.decision.answer.useMutation();

    const answer = (
        decision: Pick<Decision, 'chatId' | 'id' | 'messageId'>,
        value: DecisionAnswer,
        handlers: {
            onError?: (failure: DecisionAnswerFailure) => void;
            onSuccess?: () => void;
        } = {}
    ) => {
        mutation.mutate(
            { answer: value, decisionId: decision.id, nonce: crypto.randomUUID(), serverId },
            {
                onError: (error) => {
                    const failure = decisionAnswerFailure(error.data?.code);
                    if (failure === 'closed' || failure === 'gone') {
                        coalescer.noteMessageAnnotated({
                            chatId: decision.chatId,
                            messageId: decision.messageId,
                            serverId,
                        });
                        void utils.decision.listOpen.invalidate({ serverId });
                    }
                    handlers.onError?.(failure);
                },
                onSuccess: () => {
                    coalescer.noteMessageAnnotated({
                        chatId: decision.chatId,
                        messageId: decision.messageId,
                        serverId,
                    });
                    handlers.onSuccess?.();
                },
            }
        );
    };

    return { answer, isPending: mutation.isPending };
}

export function decisionAnswerFailure(code: string | undefined) {
    switch (code) {
        case 'CONFLICT':
            return 'closed' satisfies DecisionAnswerFailure;
        case 'FORBIDDEN':
            return 'denied' satisfies DecisionAnswerFailure;
        case 'NOT_FOUND':
            return 'gone' satisfies DecisionAnswerFailure;
        case 'BAD_REQUEST':
            return 'invalid' satisfies DecisionAnswerFailure;
        default:
            return 'failed' satisfies DecisionAnswerFailure;
    }
}

export const decisionAnswerFailureCopy: Record<DecisionAnswerFailure, string> = {
    closed: 'This Decision closed before your answer went through.',
    denied: 'Only the person this Decision asks can answer it.',
    failed: 'Your answer didn’t send. Try again.',
    gone: 'This Decision no longer exists.',
    invalid: 'That option isn’t one of this Decision’s options.',
};
