import type { Decision, DecisionAnswer } from '@haus/api';
import { TRPCClientError } from '@trpc/client';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { commitFieldDraft, dropFieldDraft } from '../field-drafts.ts';

export type DecisionAnswerFailure = 'closed' | 'denied' | 'failed' | 'gone' | 'invalid';

export function decisionDraftKey(decisionId: string) {
    return `decision:${decisionId}:answer`;
}

export function useAnswerDecision(serverId: string) {
    const coalescer = useTargetedReadCoalescer();
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(leaveToCaller);

    return async (
        decision: Pick<Decision, 'chatId' | 'id' | 'messageId'>,
        value: DecisionAnswer
    ) => {
        const draftKey = decisionDraftKey(decision.id);
        const answering = write({
            field: 'answer',
            record: `decision:${decision.id}`,
            send: () =>
                client.decision.answer.mutate({
                    answer: value,
                    decisionId: decision.id,
                    nonce: crypto.randomUUID(),
                    serverId,
                }),
            shows: [
                shown(hausTrpc.decision.listOpen, { serverId }, (open) =>
                    removeItem(open, (entry) => entry.decision.id === decision.id)
                ),
            ],
        }).then((outcome) =>
            outcome.saved ? null : decisionAnswerFailure(refusalCode(outcome.error))
        );
        if (value.kind === 'text') {
            void commitFieldDraft(draftKey, value.text, () => refusedOrSettled(answering));
        }
        const failure = await answering;
        if (isSettled(failure)) {
            dropFieldDraft(draftKey);
            coalescer.noteMessageAnnotated({
                chatId: decision.chatId,
                messageId: decision.messageId,
                serverId,
            });
        }
        return failure;
    };
}

function leaveToCaller() {
    return;
}

async function refusedOrSettled(answering: Promise<DecisionAnswerFailure | null>) {
    const failure = await answering;
    if (!isSettled(failure)) {
        throw new Error(failure ?? undefined);
    }
}

function isSettled(failure: DecisionAnswerFailure | null) {
    return failure === null || failure === 'closed' || failure === 'gone';
}

function refusalCode(error: Error | null) {
    return error instanceof TRPCClientError ? error.data?.code : undefined;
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
