import { captainFoldersSchema, moveCaptainInputSchema } from '@haus/api';
import { moveCaptain } from '../../server-agents/captain-folders.ts';
import { captainFolderProcedure } from './procedure.ts';

export const moveCaptainProcedure = captainFolderProcedure
    .input(moveCaptainInputSchema)
    .output(captainFoldersSchema)
    .mutation(({ ctx, input }) => moveCaptain(ctx.hausDb, ctx.member, input));
