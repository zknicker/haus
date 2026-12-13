import { expect, test } from 'bun:test';
import { hausAgentVersion } from '@haus/api';
import { computerA, suiteState } from './haus-agents.fixture.ts';

export function registerSavesDesiredConfigTheCases() {
    test('saves desired config from the runner catalog while the Computer is offline, immutably assigned', async () => {
        await suiteState.harness
            .sql`update computers set health = 'offline' where id = ${computerA}`;

        const [agent] = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        const reconfigured = await suiteState.owner.trpc.agent.configure.mutate({
            agentId: agent.id,
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });

        expect(reconfigured).toMatchObject({
            computerId: computerA,
            desiredModelId: 'gpt-5.6-terra',
            status: 'pending',
        });
        const [rotated] = await suiteState.harness.sql`
        select session_generation, session_reset_kind
        from agents
        where id = ${agent.id}
    `;
        expect(rotated).toMatchObject({
            session_generation: 2,
            session_reset_kind: 'session',
        });
        const rotations = await suiteState.harness.sql`
        select generation, reason from agent_session_rotations where agent_id = ${agent.id}
    `;
        expect(rotations).toEqual([{ generation: 2, reason: 'configuration' }]);
        const dmMessages = await suiteState.harness.sql`
        select id from chat_messages where chat_id = ${agent.captainChatId}
    `;
        expect(dmMessages).toEqual([]);

        await expect(
            suiteState.owner.trpc.agent.sessionRotation.query({
                agentId: agent.id,
                generation: 2,
                serverId: suiteState.serverId,
            })
        ).resolves.toMatchObject({
            generation: 2,
            previousDurationMs: expect.any(Number),
            reason: 'configuration',
            rotatedAt: expect.any(String),
        });
        await expect(
            suiteState.owner.trpc.agent.sessionRotation.query({
                agentId: agent.id,
                generation: 1,
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/no session rotation/i);
        await expect(
            suiteState.member.trpc.agent.sessionRotation.query({
                agentId: agent.id,
                generation: 2,
                serverId: suiteState.serverId,
            })
        ).resolves.toMatchObject({ generation: 2, reason: 'configuration' });

        await suiteState.owner.trpc.agent.configure.mutate({
            agentId: agent.id,
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const [unchanged] = await suiteState.harness.sql`
        select session_generation
        from agents
        where id = ${agent.id}
    `;
        expect(unchanged?.session_generation).toBe(2);
        const [rotationCount] = await suiteState.harness.sql`
        select count(*)::int as count
        from agent_session_rotations where agent_id = ${agent.id}
    `;
        expect(rotationCount?.count).toBe(1);

        await expect(
            suiteState.owner.trpc.agent.configure.mutate({
                agentId: agent.id,
                modelId: 'gpt-5.6-unreleased',
                runtimeId: 'codex',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/does not offer the model/i);
    });

    test('shows pending, then applied, then degraded as effective state is reported', async () => {
        const [agent] = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });

        await suiteState.harness.sql`
        update agents
        set effective_runtime_id = desired_runtime_id,
            effective_model_id = desired_model_id,
            effective_reasoning_effort = desired_reasoning_effort,
            effective_missing = null,
            effective_reported_at = now()
        where id = ${agent.id}
    `;
        let refreshed = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        expect(refreshed[0]?.status).toBe('applied');
        expect(refreshed[0]?.hausAgent.status).toBe('pending');

        await suiteState.harness.sql`
        update agents
        set effective_haus_agent_applied_at = now(),
            effective_haus_agent_status = 'current',
            effective_haus_agent_version = ${hausAgentVersion}
        where id = ${agent.id}
    `;
        refreshed = await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId });
        expect(refreshed[0]?.hausAgent).toMatchObject({
            appliedVersion: hausAgentVersion,
            currentVersion: hausAgentVersion,
            status: 'current',
        });

        await suiteState.harness.sql`
        update agents
        set effective_haus_agent_status = 'failed',
            effective_haus_agent_version = '0.9.0'
        where id = ${agent.id}
    `;
        refreshed = await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId });
        expect(refreshed[0]?.hausAgent).toMatchObject({
            appliedVersion: '0.9.0',
            currentVersion: hausAgentVersion,
            status: 'failed',
        });

        await suiteState.harness.sql`
        update agents set effective_missing = ${['model:gpt-5.6-terra']}::jsonb
        where id = ${agent.id}
    `;
        refreshed = await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId });
        expect(refreshed[0]?.status).toBe('degraded');
        expect(refreshed[0]?.missingResources).toEqual(['model:gpt-5.6-terra']);

        await suiteState.harness.sql`
        update agents
        set effective_missing = null, effective_model_id = 'gpt-5.6-sol'
        where id = ${agent.id}
    `;
        refreshed = await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId });
        expect(refreshed[0]?.status).toBe('pending');
    });
}
