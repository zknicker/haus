import { taskListInputSchema, taskListSchema } from '@haus/api';
import { memberTaskActor } from '../../tasks/task-actor.ts';
import { listTasks } from '../../tasks/task-list.ts';
import { withTaskPullStatuses } from '../../tasks/task-pull-request-readings.ts';
import { taskProcedure } from './procedure.ts';

export const listTasksProcedure = taskProcedure
    .input(taskListInputSchema)
    .output(taskListSchema)
    .query(async ({ ctx, input }) => {
        const tasks = await listTasks(ctx.hausDb, memberTaskActor(ctx.member), input);
        return input.archived ? tasks : withTaskPullStatuses(ctx.hausDb, input.serverId, tasks);
    });
