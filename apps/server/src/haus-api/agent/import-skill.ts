import { agentImportSkillInputSchema, agentImportSkillResultSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { agentUpdatedTopic } from '../../realtime/topics.ts';
import { AgentConfigDeniedError } from '../../server-agents/agent-config-errors.ts';
import { importAgentSkill } from '../../server-agents/import-agent-skill.ts';
import { memberProcedure } from '../server/procedure.ts';

export const importAgentSkillProcedure = memberProcedure
    .input(agentImportSkillInputSchema)
    .output(agentImportSkillResultSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            const accepted = await importAgentSkill(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member,
                input
            );
            agentUpdatedTopic.announce({
                agentId: input.agentId,
                serverId: input.serverId,
            });
            return accepted;
        } catch (cause) {
            if (cause instanceof AgentConfigDeniedError) {
                throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
            }
            throw cause;
        }
    });
