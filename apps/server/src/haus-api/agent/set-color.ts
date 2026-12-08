import { agentSchema, setAgentColorInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { agentUpdatedTopic } from '../../realtime/topics.ts';
import { AgentConfigDeniedError } from '../../server-agents/agent-config-errors.ts';
import { setAgentColor } from '../../server-agents/set-agent-color.ts';
import { memberProcedure } from '../server/procedure.ts';

export const setAgentColorProcedure = memberProcedure
    .input(setAgentColorInputSchema)
    .output(agentSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            const agent = await setAgentColor(ctx.hausDb, ctx.member, input);
            agentUpdatedTopic.announce({ agentId: input.agentId, serverId: input.serverId });
            return agent;
        } catch (cause) {
            if (cause instanceof AgentConfigDeniedError) {
                throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
            }
            throw cause;
        }
    });
