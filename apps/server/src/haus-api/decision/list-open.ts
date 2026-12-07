import { decisionListOpenInputSchema, openDecisionListSchema } from '@haus/api';
import { listOpenDecisions } from '../../decisions/list-open-decisions.ts';
import { decisionProcedure } from './procedure.ts';

export const listOpenDecisionsProcedure = decisionProcedure
    .input(decisionListOpenInputSchema)
    .output(openDecisionListSchema)
    .query(async ({ ctx, input }) => await listOpenDecisions(ctx.hausDb, ctx.member, input));
