import type { TaskActor } from '@haus/api';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';

export function agentActor(runner: Pick<ResolvedRunner, 'agentId'>) {
    return { agentId: runner.agentId, kind: 'agent' } satisfies TaskActor;
}
