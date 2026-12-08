import { agentPinsInputSchema, agentPinsSchema, setAgentPinnedInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { AgentConfigDeniedError } from '../../server-agents/agent-config-errors.ts';
import { listAgentPins, setAgentPinned } from '../../server-agents/agent-pins.ts';
import { memberProcedure } from '../server/procedure.ts';

export const agentPinsProcedure = memberProcedure
    .input(agentPinsInputSchema)
    .output(agentPinsSchema)
    .query(({ ctx, input }) => listAgentPins(ctx.hausDb, ctx.member, input.serverId));

export const setAgentPinnedProcedure = memberProcedure
    .input(setAgentPinnedInputSchema)
    .output(agentPinsSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await setAgentPinned(ctx.hausDb, ctx.member, input);
        } catch (cause) {
            if (cause instanceof AgentConfigDeniedError) {
                throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
            }
            throw cause;
        }
    });
