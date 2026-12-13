import type { AgentCurrentActivity } from '@haus/api';

export function activity(overrides: Partial<AgentCurrentActivity> = {}) {
    return {
        agentId: 'agt_one',
        category: 'thinking',
        id: 'aev_one',
        occurredAt: '2026-08-11T12:00:00.000Z',
        runStartedAt: null,
        phase: 'started',
        position: 1,
        producer: 'server',
        producerId: 'server',
        producerSequence: 1,
        runId: 'run_one',
        serverId: 'srv_one',
        ...overrides,
    } satisfies AgentCurrentActivity;
}
