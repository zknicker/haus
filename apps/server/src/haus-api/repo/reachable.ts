import { repoReachableInputSchema, repoReachableSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const reachableReposProcedure = memberProcedure
    .input(repoReachableInputSchema)
    .output(repoReachableSchema)
    .query(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'repo.reachable is not implemented yet.',
        });
    });
