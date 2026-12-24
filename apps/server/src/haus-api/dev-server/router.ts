import { createRouter } from '../trpc.ts';
import { listDevServersProcedure } from './list.ts';
import { onDevServersChangedProcedure } from './on-changed.ts';
import { stopDevServerProcedure } from './stop.ts';

export const devServerRouter = createRouter({
    list: listDevServersProcedure,
    onChanged: onDevServersChangedProcedure,
    stop: stopDevServerProcedure,
});
