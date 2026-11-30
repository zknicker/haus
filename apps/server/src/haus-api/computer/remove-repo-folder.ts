import {
    computerRemoveRepoFolderInputSchema,
    computerRemoveRepoFolderResultSchema,
} from '@haus/api';
import { removeRepoFolder } from '../../repos/manage-repo-folders.ts';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const removeComputerRepoFolderProcedure = memberProcedure
    .input(computerRemoveRepoFolderInputSchema)
    .output(computerRemoveRepoFolderResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await removeRepoFolder(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
