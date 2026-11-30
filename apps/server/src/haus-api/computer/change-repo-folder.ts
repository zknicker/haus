import {
    computerChangeRepoFolderInputSchema,
    computerChangeRepoFolderResultSchema,
} from '@haus/api';
import { changeRepoFolder } from '../../repos/manage-repo-folders.ts';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const changeRepoFolderProcedure = memberProcedure
    .input(computerChangeRepoFolderInputSchema)
    .output(computerChangeRepoFolderResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await changeRepoFolder(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
