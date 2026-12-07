import { TRPCError } from '@trpc/server';
import {
    DecisionAnswerDeniedError,
    InvalidDecisionAnswerError,
} from '../../decisions/answer-decision.ts';
import { DecisionClosedError, DecisionNotFoundError } from '../../decisions/decision-errors.ts';
import { chatProcedure } from '../chat/procedure.ts';

export const decisionProcedure = chatProcedure.use(async ({ next }) => {
    const result = await next();

    if (result.ok) {
        return result;
    }

    const { cause } = result.error;

    if (cause instanceof DecisionNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    if (cause instanceof DecisionAnswerDeniedError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }

    if (cause instanceof DecisionClosedError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }

    if (cause instanceof InvalidDecisionAnswerError) {
        throw new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
    }

    throw result.error;
});
