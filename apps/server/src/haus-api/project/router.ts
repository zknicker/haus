import { createRouter } from '../trpc.ts';
import { archiveProjectProcedure } from './archive.ts';
import { createProjectProcedure } from './create.ts';
import { deleteProjectProcedure } from './delete.ts';
import { listProjectsProcedure } from './list.ts';
import { onProjectUpdatedProcedure } from './on-updated.ts';
import { setProjectConnectionProcedure } from './set-connection.ts';
import { setProjectDefaultMachineProcedure } from './set-default-machine.ts';
import { unarchiveProjectProcedure } from './unarchive.ts';
import { updateProjectProcedure } from './update.ts';

export const projectRouter = createRouter({
    archive: archiveProjectProcedure,
    create: createProjectProcedure,
    delete: deleteProjectProcedure,
    list: listProjectsProcedure,
    onUpdated: onProjectUpdatedProcedure,
    setConnection: setProjectConnectionProcedure,
    setDefaultMachine: setProjectDefaultMachineProcedure,
    unarchive: unarchiveProjectProcedure,
    update: updateProjectProcedure,
});
