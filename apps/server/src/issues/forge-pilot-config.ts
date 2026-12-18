const target = process.env.HAUS_FORGE_PILOT;
export const forgePilotAgentId = target?.startsWith('agt_') ? target : 'agt_forgepilot0001';

export const forgePilotHandle = 'forge';

export function forgePilotEnabled() {
    const flag = process.env.HAUS_FORGE_PILOT;
    return flag === '1' || flag === forgePilotAgentId;
}

export function isForgePilotAgent(agentId: string | null | undefined) {
    return agentId === forgePilotAgentId;
}
