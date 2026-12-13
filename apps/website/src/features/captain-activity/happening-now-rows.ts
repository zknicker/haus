import type { HappeningNowAgent } from './captain-activity.ts';

export interface HappeningNowRow {
    agent: HappeningNowAgent;
    id: string;
    kind: 'agent';
}

export function toHappeningNowRows(agents: readonly HappeningNowAgent[]) {
    return agents.map<HappeningNowRow>((agent) => ({ agent, id: agent.id, kind: 'agent' }));
}
