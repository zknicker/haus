import { agentDeliveryControlInputSchema, agentDeliveryStateSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { agentUpdatedTopic } from '../../realtime/topics.ts';
import { AgentConfigDeniedError } from '../../server-agents/agent-config-errors.ts';
import {
    assertAgentDeliveryAccess,
    readAgentDeliveryState,
} from '../../server-agents/agent-delivery-control.ts';
import { readTaskDescendants } from '../../tasks/task-descendants.ts';
import { memberProcedure } from '../server/procedure.ts';

export const stopAgentProcedure = memberProcedure
    .input(agentDeliveryControlInputSchema)
    .output(agentDeliveryStateSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            await assertAgentDeliveryAccess(ctx.hausDb, ctx.member, input);
            await ctx.agentDelivery.stop(input);
            for (const { agentId } of await readTaskDescendants(ctx.hausDb, input)) {
                if (!agentId) {
                    continue;
                }
                await ctx.agentDelivery.stop({ agentId, serverId: input.serverId });
                agentUpdatedTopic.announce({ agentId, serverId: input.serverId });
            }
            agentUpdatedTopic.announce({
                agentId: input.agentId,
                serverId: input.serverId,
            });
            return await readAgentDeliveryState(ctx.hausDb, ctx.member, input);
        } catch (cause) {
            if (cause instanceof AgentConfigDeniedError) {
                throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
            }
            throw cause;
        }
    });
