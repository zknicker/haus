import { computerReposFolderResultSchema, computerSetReposFolderInputSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { setReposFolderFromApp } from '../../repos/repos-folder.ts';
import { memberProcedure } from '../server/procedure.ts';

export const setReposFolderProcedure = memberProcedure
    .input(computerSetReposFolderInputSchema)
    .output(computerReposFolderResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await setReposFolderFromApp(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
