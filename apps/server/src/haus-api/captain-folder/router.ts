import { createRouter } from '../trpc.ts';
import { createCaptainFolderProcedure } from './create.ts';
import { deleteCaptainFolderProcedure } from './delete.ts';
import { listCaptainFoldersProcedure } from './list.ts';
import { moveCaptainProcedure } from './move.ts';
import { renameCaptainFolderProcedure } from './rename.ts';

export const captainFolderRouter = createRouter({
    create: createCaptainFolderProcedure,
    delete: deleteCaptainFolderProcedure,
    list: listCaptainFoldersProcedure,
    move: moveCaptainProcedure,
    rename: renameCaptainFolderProcedure,
});
