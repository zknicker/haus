import { repoAddInputSchema, repoAddResultSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { addServerRepo } from '../../repos/server-repos.ts';
import { memberProcedure } from '../server/procedure.ts';

export const addRepoProcedure = memberProcedure
    .input(repoAddInputSchema)
    .output(repoAddResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await addServerRepo(ctx.hausDb, ctx.githubApp, ctx.member?.id ?? null, input);
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
