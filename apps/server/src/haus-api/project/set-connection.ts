import { mcpGrantSchema, projectConnectionInputSchema } from '@haus/api';
import { mcpUpdatedTopic } from '../../realtime/topics.ts';
import { setProjectConnection } from '../../server-mcp/state.ts';
import { projectProcedure } from './procedure.ts';

export const setProjectConnectionProcedure = projectProcedure
    .input(projectConnectionInputSchema)
    .output(mcpGrantSchema)
    .mutation(async ({ ctx, input }) => {
        const grant = await setProjectConnection(ctx.hausDb, ctx.member, input);
        mcpUpdatedTopic.announce({ serverId: input.serverId });
        return grant;
    });
