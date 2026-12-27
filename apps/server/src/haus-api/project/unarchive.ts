import { projectLifecycleInputSchema, projectMutationResultSchema } from '@haus/api';
import { unarchiveProject } from '../../projects/project-lifecycle.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { projectProcedure } from './procedure.ts';

export const unarchiveProjectProcedure = projectProcedure
    .input(projectLifecycleInputSchema)
    .output(projectMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const { events, project } = await unarchiveProject(ctx.hausDb, ctx.member, input);
        publishRealtime(events);
        return { project };
    });
