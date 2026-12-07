import { expect, test } from 'bun:test';
import { agentColorPresets } from '@haus/api';
import { derivedAgentColor, resolveAgentColor } from './agent-color.ts';

const id = 'agt_blippy';

test('a derived colour is stable for one id and is a preset', () => {
    expect(derivedAgentColor(id)).toBe(derivedAgentColor(id));
    expect(agentColorPresets.map((preset) => preset.color)).toContain(derivedAgentColor(id));
});

test('the chosen colour wins, then the avatar colour, then the id hash', () => {
    expect(resolveAgentColor({ avatarColor: '#0d9488', color: '#ea580c', id })).toBe('#ea580c');
    expect(resolveAgentColor({ avatarColor: '#0d9488', color: null, id })).toBe('#0d9488');
    expect(resolveAgentColor({ avatarColor: null, color: null, id })).toBe(derivedAgentColor(id));
});

test('every preset is reachable from some id', () => {
    const reached = new Set(
        Array.from({ length: 200 }, (_, index) => derivedAgentColor(`agt_${index}`))
    );
    expect(reached.size).toBe(agentColorPresets.length);
});
