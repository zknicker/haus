import { captainFoldersSchema, renameCaptainFolderInputSchema } from '@haus/api';
import { renameCaptainFolder } from '../../server-agents/captain-folders.ts';
import { captainFolderProcedure } from './procedure.ts';

export const renameCaptainFolderProcedure = captainFolderProcedure
    .input(renameCaptainFolderInputSchema)
    .output(captainFoldersSchema)
    .mutation(({ ctx, input }) => renameCaptainFolder(ctx.hausDb, ctx.member, input));
