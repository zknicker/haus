import { type Agent, agentColorPresets } from '@haus/api';

export function resolveAgentColor(agent: Pick<Agent, 'avatarColor' | 'color' | 'id'>) {
    return agent.color ?? agent.avatarColor ?? derivedAgentColor(agent.id);
}

export function derivedAgentColor(id: string) {
    const preset = agentColorPresets[fnv1a(id) % agentColorPresets.length];
    if (!preset) {
        throw new Error('Agent colour presets are empty.');
    }
    return preset.color;
}

function fnv1a(id: string) {
    let hash = 0x81_1c_9d_c5;
    for (let index = 0; index < id.length; index += 1) {
        hash ^= id.charCodeAt(index);
        hash = Math.imul(hash, 0x01_00_01_93);
    }
    return hash >>> 0;
}
