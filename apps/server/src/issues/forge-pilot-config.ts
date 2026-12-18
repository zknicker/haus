const target = process.env.HAUS_FORGE_PILOT?.split(':')[0];
export const forgePilotAgentId = target?.startsWith('agt_') ? target : 'agt_forgepilot0001';

export const forgePilotHandle = 'forge';

export function forgePilotScope() {
    const flag = process.env.HAUS_FORGE_PILOT;
    if (flag === '1' || flag === forgePilotAgentId) {
        return { issueId: null };
    }
    const [agentId, issueId, extra] = flag?.split(':') ?? [];
    if (
        agentId !== forgePilotAgentId ||
        !issueId ||
        extra !== undefined ||
        !/^iss_[\w-]+$/u.test(issueId)
    ) {
        return null;
    }
    return { issueId };
}

export function forgePilotEnabled(issueId: string) {
    const scope = forgePilotScope();
    return scope !== null && (scope.issueId === null || scope.issueId === issueId);
}

export function isForgePilotAgent(agentId: string | null | undefined) {
    return agentId === forgePilotAgentId;
}
