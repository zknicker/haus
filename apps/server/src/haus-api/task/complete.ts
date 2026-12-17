import { taskCompleteInputSchema, taskMutationResultSchema } from '@haus/api';
import { memberTaskActor } from '../../tasks/task-actor.ts';
import { completeTask } from '../../tasks/task-completion.ts';
import { commitTaskWrite, taskProcedure } from './procedure.ts';

export const completeTaskProcedure = taskProcedure
    .input(taskCompleteInputSchema)
    .output(taskMutationResultSchema)
    .mutation(async ({ ctx, input }) =>
        commitTaskWrite(
            ctx,
            await completeTask(ctx.hausDb, memberTaskActor(ctx.member), ctx.agentDelivery, input)
        )
    );
