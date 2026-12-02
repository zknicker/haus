import { createRouter } from '../trpc.ts';
import { answerDecisionProcedure } from './answer.ts';
import { listOpenDecisionsProcedure } from './list-open.ts';
import { onDecisionChangedProcedure } from './on-changed.ts';

export const decisionRouter = createRouter({
    answer: answerDecisionProcedure,
    listOpen: listOpenDecisionsProcedure,
    onChanged: onDecisionChangedProcedure,
});
