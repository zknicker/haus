import { createRouter } from '../trpc.ts';
import { listTaskCheckoutsProcedure } from './list.ts';
import { onTaskCheckoutsChangedProcedure } from './on-changed.ts';

export const taskCheckoutRouter = createRouter({
    list: listTaskCheckoutsProcedure,
    onChanged: onTaskCheckoutsChangedProcedure,
});
