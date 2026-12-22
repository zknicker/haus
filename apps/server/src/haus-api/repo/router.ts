import { createRouter } from '../trpc.ts';
import { repoAccessProcedure } from './access.ts';
import { addRepoProcedure } from './add.ts';
import { repoBranchesProcedure } from './branches.ts';
import { listReposProcedure } from './list.ts';
import { onRepoUpdatedProcedure } from './on-updated.ts';
import { reachableReposProcedure } from './reachable.ts';
import { removeRepoProcedure } from './remove.ts';

export const repoRouter = createRouter({
    access: repoAccessProcedure,
    add: addRepoProcedure,
    branches: repoBranchesProcedure,
    list: listReposProcedure,
    onUpdated: onRepoUpdatedProcedure,
    reachable: reachableReposProcedure,
    remove: removeRepoProcedure,
});
