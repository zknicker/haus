import { repoRemoveInputSchema, repoRemoveResultSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { removeServerRepo } from '../../repos/server-repos.ts';
import { memberProcedure } from '../server/procedure.ts';

export const removeRepoProcedure = memberProcedure
    .input(repoRemoveInputSchema)
    .output(repoRemoveResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await removeServerRepo(ctx.hausDb, ctx.member?.id ?? null, input);
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
