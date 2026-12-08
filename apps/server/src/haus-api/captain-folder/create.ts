import { captainFoldersSchema, createCaptainFolderInputSchema } from '@haus/api';
import { createCaptainFolder } from '../../server-agents/captain-folders.ts';
import { captainFolderProcedure } from './procedure.ts';

export const createCaptainFolderProcedure = captainFolderProcedure
    .input(createCaptainFolderInputSchema)
    .output(captainFoldersSchema)
    .mutation(({ ctx, input }) => createCaptainFolder(ctx.hausDb, ctx.member, input));
