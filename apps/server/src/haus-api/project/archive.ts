import { projectLifecycleInputSchema, projectMutationResultSchema } from '@haus/api';
import { archiveProject } from '../../projects/project-lifecycle.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { projectProcedure } from './procedure.ts';

export const archiveProjectProcedure = projectProcedure
    .input(projectLifecycleInputSchema)
    .output(projectMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const { events, project } = await archiveProject(ctx.hausDb, ctx.member, input);
        publishRealtime(events);
        return { project };
    });
