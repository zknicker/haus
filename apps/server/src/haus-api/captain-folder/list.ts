import { captainFoldersInputSchema, captainFoldersSchema } from '@haus/api';
import { listCaptainFolders } from '../../server-agents/captain-folders.ts';
import { captainFolderProcedure } from './procedure.ts';

export const listCaptainFoldersProcedure = captainFolderProcedure
    .input(captainFoldersInputSchema)
    .output(captainFoldersSchema)
    .query(({ ctx, input }) => listCaptainFolders(ctx.hausDb, ctx.member, input.serverId));
