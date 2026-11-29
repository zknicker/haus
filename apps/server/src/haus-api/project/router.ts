import { createRouter } from '../trpc.ts';
import { createProjectProcedure } from './create.ts';
import { listProjectsProcedure } from './list.ts';
import { onProjectUpdatedProcedure } from './on-updated.ts';
import { setProjectConnectionProcedure } from './set-connection.ts';
import { setProjectDefaultMachineProcedure } from './set-default-machine.ts';
import { updateProjectProcedure } from './update.ts';

export const projectRouter = createRouter({
    create: createProjectProcedure,
    list: listProjectsProcedure,
    onUpdated: onProjectUpdatedProcedure,
    setConnection: setProjectConnectionProcedure,
    setDefaultMachine: setProjectDefaultMachineProcedure,
    update: updateProjectProcedure,
});
