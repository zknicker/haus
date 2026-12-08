import {
    agentCreateAgentRequestSchema,
    agentSetAgentAvatarInputSchema,
    agentUpdateAgentInputSchema,
} from '@haus/api';
import type { FastifyInstance } from 'fastify';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { AvatarImageService } from '../avatar-generation/service.ts';
import type { ManagedSkillSeeder } from '../managed-skills/seeder.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { agentUpdatedTopic } from '../realtime/topics.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { createAgentFromAgent } from '../server-agents/create-agent-from-agent.ts';
import { precheckAgentCreation } from '../server-agents/creation-request.ts';
import { setAgentAvatarFromAgent } from '../server-agents/set-agent-avatar-from-agent.ts';
import {
    resolveEditableAgent,
    updateAgentDescription,
} from '../server-agents/update-agent-description.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { generateCreationAvatar, sendAgentRouteFailure } from './agent-route-failures.ts';
import { authorizeAgentRunner, sendAgentApiError } from './auth.ts';
import { describeInvalidAgentProfileWrite } from './description-invalid.ts';

export function registerAgentAgentRoutes(
    app: FastifyInstance,
    dependencies: {
        agentDelivery: AgentDelivery;
        avatarImageService: AvatarImageService;
        db: HausDatabase;
        managedSkills: ManagedSkillSeeder;
        modelCatalog: AgentModelCatalog;
        postCommitWork: ServerPostCommitWork;
    }
) {
    app.post('/api/agent/agents', async (request, reply) => {
        const runner = await authorizeAgentRunner(dependencies.db, request);
        if (!runner) {
            return missingToken(reply);
        }
        const parsed = agentCreateAgentRequestSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(
                reply,
                400,
                'INVALID_ARG',
                describeInvalidAgentProfileWrite(parsed.error, 'The Agent request was invalid.')
            );
        }
        try {
            const precheck = await precheckAgentCreation(dependencies.db, runner, parsed.data);
            const avatar = precheck.replayed
                ? { bytes: null, outcome: { status: 'none' as const } }
                : await generateCreationAvatar(
                      dependencies.avatarImageService,
                      runner,
                      parsed.data
                  );
            const created = await createAgentFromAgent(
                dependencies.db,
                runner,
                parsed.data,
                avatar,
                dependencies.modelCatalog
            );
            for (const event of created.events) {
                publishRealtime(event);
            }
            const configure = created.configure;
            if (configure) {
                void dependencies.postCommitWork.run(
                    'agent.configure-after-agent-create',
                    async () => {
                        await dependencies.managedSkills.seedAgent(
                            { agentId: configure.agentId, serverId: runner.serverId },
                            dependencies.postCommitWork
                        );
                        await dependencies.agentDelivery.configureAgent(configure);
                        await dependencies.agentDelivery.dispatchAgent(
                            configure.agentId,
                            runner.serverId
                        );
                    }
                );
            }
            agentUpdatedTopic.announce({
                agentId: created.receipt.agent.agentId,
                serverId: runner.serverId,
            });
            return created.receipt;
        } catch (cause) {
            return sendAgentRouteFailure(reply, cause, parsed.data.target);
        }
    });

    app.post('/api/agent/agents/update', async (request, reply) => {
        const runner = await authorizeAgentRunner(dependencies.db, request);
        if (!runner) {
            return missingToken(reply);
        }
        const parsed = agentUpdateAgentInputSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(
                reply,
                400,
                'INVALID_ARG',
                describeInvalidAgentProfileWrite(parsed.error, 'The update request was invalid.')
            );
        }
        try {
            const agent = await updateAgentDescription(dependencies.db, runner, parsed.data);
            agentUpdatedTopic.announce({
                agentId: agent.agentId,
                serverId: runner.serverId,
            });
            return { agent };
        } catch (cause) {
            return sendAgentRouteFailure(reply, cause, null);
        }
    });

    app.post('/api/agent/agents/avatar', async (request, reply) => {
        const runner = await authorizeAgentRunner(dependencies.db, request);
        if (!runner) {
            return missingToken(reply);
        }
        const parsed = agentSetAgentAvatarInputSchema.safeParse(request.body);
        if (!parsed.success) {
            return sendAgentApiError(reply, 400, 'INVALID_ARG', 'The avatar request was invalid.');
        }
        try {
            await resolveEditableAgent(dependencies.db, runner.serverId, parsed.data.agent);
            const image = await dependencies.avatarImageService.generate({
                agentId: runner.agentId,
                concept: parsed.data.concept,
                serverId: runner.serverId,
            });
            const receipt = await setAgentAvatarFromAgent(dependencies.db, runner, {
                agent: parsed.data.agent,
                avatar: image,
            });
            agentUpdatedTopic.announce({
                agentId: receipt.agent.agentId,
                serverId: runner.serverId,
            });
            return receipt;
        } catch (cause) {
            return sendAgentRouteFailure(reply, cause, null);
        }
    });
}

function missingToken(reply: Parameters<typeof sendAgentApiError>[0]): unknown {
    return sendAgentApiError(reply, 401, 'MISSING_TOKEN', 'A valid runner credential is required.');
}
