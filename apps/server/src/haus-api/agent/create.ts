import { agentCreatedSchema, createAgentInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { AvatarRejectedError } from '../../avatars/avatar-errors.ts';
import { ChatArchivedError } from '../../chats/chat-access.ts';
import { ProjectNotFoundError } from '../../projects/project-errors.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { agentUpdatedTopic } from '../../realtime/topics.ts';
import { AgentConfigDeniedError } from '../../server-agents/agent-config-errors.ts';
import { createAgent } from '../../server-agents/create-agent.ts';
import { memberProcedure } from '../server/procedure.ts';

export const createAgentProcedure = memberProcedure
    .input(createAgentInputSchema)
    .output(agentCreatedSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            const { events, ...created } = await createAgent(
                ctx.hausDb,
                ctx.member,
                input,
                ctx.modelConnections.catalog
            );
            for (const event of events) {
                publishRealtime(event);
            }
            await ctx.managedSkills.seedAgent(
                { agentId: created.agent.id, serverId: input.serverId },
                ctx.postCommitWork
            );
            await ctx.agentDelivery.configureAgent({
                agentDescription: created.agent.description,
                agentId: created.agent.id,
                agentName: created.agent.displayName,
                computerId: created.agent.computerId,
                modelId: created.agent.desiredModelId,
                reasoningEffort: created.agent.desiredReasoningEffort,
                runtimeId: created.agent.desiredRuntimeId,
            });
            // After configure, so the Computer knows the Agent its greeting wakes.
            await ctx.postCommitWork.wakeAgents(ctx.agentDelivery, [
                { agentId: created.agent.id, serverId: input.serverId },
            ]);
            agentUpdatedTopic.announce({
                agentId: created.agent.id,
                serverId: input.serverId,
            });
            return created;
        } catch (cause) {
            if (cause instanceof AgentConfigDeniedError) {
                throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
            }
            if (cause instanceof AvatarRejectedError) {
                throw new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
            }
            if (cause instanceof ProjectNotFoundError) {
                throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
            }
            if (cause instanceof ChatArchivedError) {
                throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
            }
            throw cause;
        }
    });
