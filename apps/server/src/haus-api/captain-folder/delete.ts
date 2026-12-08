import { captainFoldersSchema, deleteCaptainFolderInputSchema } from '@haus/api';
import { deleteCaptainFolder } from '../../server-agents/captain-folders.ts';
import { captainFolderProcedure } from './procedure.ts';

export const deleteCaptainFolderProcedure = captainFolderProcedure
    .input(deleteCaptainFolderInputSchema)
    .output(captainFoldersSchema)
    .mutation(({ ctx, input }) => deleteCaptainFolder(ctx.hausDb, ctx.member, input));
