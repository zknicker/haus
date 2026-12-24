import { taskMutationResultSchema, taskStartInputSchema } from '@haus/api';
import { nameTask, needsTaskName } from '../../tasks/task-name.ts';
import { startPersonTask } from '../../tasks/task-start-person.ts';
import { commitTaskWrite, taskProcedure } from './procedure.ts';

export const startTaskProcedure = taskProcedure
    .input(taskStartInputSchema)
    .output(taskMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const started = await startPersonTask(
            ctx.hausDb,
            { agentDelivery: ctx.agentDelivery, catalog: ctx.modelConnections.catalog },
            ctx.member,
            input
        );
        const { taskTitles } = ctx;
        if (taskTitles && needsTaskName(started.task, input.prompt)) {
            void ctx.postCommitWork.run('task.name', () =>
                nameTask(ctx.hausDb, taskTitles, started.task, input.prompt)
            );
        }
        return await commitTaskWrite(ctx, started);
    });
