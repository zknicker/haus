import { chatMessageReceiptSchema, decisionAnswerInputSchema } from '@haus/api';
import { answerDecision } from '../../decisions/answer-decision.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { publishTaskSessionResets } from '../../tasks/task-session.ts';
import { decisionProcedure } from './procedure.ts';

export const answerDecisionProcedure = decisionProcedure
    .input(decisionAnswerInputSchema)
    .output(chatMessageReceiptSchema)
    .mutation(async ({ ctx, input }) => {
        const result = await answerDecision(
            ctx.hausDb,
            ctx.member,
            input,
            ctx.agentDelivery,
            ctx.messageRouter
        );

        publishTaskSessionResets(result.sessions);
        publishRealtime(result.events);
        void ctx.postCommitWork.wakeRecipients(ctx.agentDelivery, result);

        return result.receipt;
    });
