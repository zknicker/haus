import type { Decision, DecisionAnswer } from '@haus/api';
import { TRPCClientError } from '@trpc/client';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';

export type DecisionAnswerFailure = 'closed' | 'denied' | 'failed' | 'gone' | 'invalid';

export function useAnswerDecision(serverId: string) {
    const coalescer = useTargetedReadCoalescer();
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.decision.answer.useMutation();

    const answer = async (
        decision: Pick<Decision, 'chatId' | 'id' | 'messageId'>,
        value: DecisionAnswer
    ) => {
        const noteAnnotated = () =>
            coalescer.noteMessageAnnotated({
                chatId: decision.chatId,
                messageId: decision.messageId,
                serverId,
            });
        try {
            await mutation.mutateAsync({
                answer: value,
                decisionId: decision.id,
                nonce: crypto.randomUUID(),
                serverId,
            });
        } catch (error) {
            const failure = decisionAnswerFailure(
                error instanceof TRPCClientError ? error.data?.code : undefined
            );
            if (failure === 'closed' || failure === 'gone') {
                noteAnnotated();
                void utils.decision.listOpen.invalidate({ serverId });
            }
            return failure;
        }
        noteAnnotated();
        return null;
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
