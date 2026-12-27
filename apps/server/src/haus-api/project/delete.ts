import { projectDeleteInputSchema, projectLifecycleInputSchema } from '@haus/api';
import { deleteProject } from '../../projects/project-lifecycle.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { announceTaskSessions } from '../../tasks/task-session.ts';
import { projectProcedure } from './procedure.ts';

export const deleteProjectProcedure = projectProcedure
    .input(projectDeleteInputSchema)
    .output(projectLifecycleInputSchema)
    .mutation(async ({ ctx, input }) => {
        const result = await deleteProject(
            ctx.hausDb,
            ctx.attachmentRoot,
            ctx.member,
            input,
            ctx.agentDelivery
        );
        publishRealtime(result.events);
        announceTaskSessions(
            { invocations: ctx.invocations, runner: ctx.runnerLink },
            result.taskSessions
        );
        void ctx.postCommitWork.wakeAgents(ctx.agentDelivery, result.taskWakes);
        return result.receipt;
    });
