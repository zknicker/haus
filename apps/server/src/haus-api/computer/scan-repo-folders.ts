import { computerRepoScanSchema, computerScanRepoFoldersInputSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { scanRepoFoldersFromApp } from '../../repos/repo-scan.ts';
import { memberProcedure } from '../server/procedure.ts';

export const scanRepoFoldersProcedure = memberProcedure
    .input(computerScanRepoFoldersInputSchema)
    .output(computerRepoScanSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await scanRepoFoldersFromApp(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
