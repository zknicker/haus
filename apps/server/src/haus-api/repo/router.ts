import { createRouter } from '../trpc.ts';
import { addRepoProcedure } from './add.ts';
import { listReposProcedure } from './list.ts';
import { onRepoUpdatedProcedure } from './on-updated.ts';
import { reachableReposProcedure } from './reachable.ts';
import { removeRepoProcedure } from './remove.ts';

export const repoRouter = createRouter({
    add: addRepoProcedure,
    list: listReposProcedure,
    onUpdated: onRepoUpdatedProcedure,
    reachable: reachableReposProcedure,
    remove: removeRepoProcedure,
});
