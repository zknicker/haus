import { expect, test } from 'bun:test';
import { type AgentPromptRenderInput, renderAgentInstructions } from './managed-instructions.ts';

test('a set conversation style renders trimmed between Personality and Runtime Context', () => {
    const prompt = render({ conversationStyle: '  Terse. Plain words. Dry humor.  ' });
    const style = prompt.indexOf('## Conversation style');

    expect(prompt.indexOf('## Personality')).toBeLessThan(style);
    expect(style).toBeLessThan(prompt.indexOf('## Current Runtime Context'));
    expect(prompt).toContain('\n\nTerse. Plain words. Dry humor.\n\n## Current Runtime Context');
});

test('an empty conversation style renders no section', () => {
    for (const conversationStyle of [null, '', '   ', undefined]) {
        expect(render({ conversationStyle })).not.toContain('## Conversation style');
    }
});

test('a set signature emoji replaces the default, and an empty one falls back to it', () => {
    const custom = render({ signatureEmoji: ' 👽 ' });
    expect(custom).toContain('react with your signature emoji (👽) on pickup');
    expect(custom).not.toContain('👀');
    for (const signatureEmoji of [null, '', '  ', undefined]) {
        expect(render({ signatureEmoji })).toContain('signature emoji (👀)');
    }
});

test('only the envelope header examples carry an em dash', () => {
    const prompt = render({
        conversationStyle: 'Warm.',
        initialRole: 'Keeps release notes current.',
    });
    const dashed = prompt
        .split('\n')
        .filter((line) => line.includes('—'))
        .filter(
            (line) =>
                !(
                    line.startsWith('[target=') ||
                    line.startsWith('After the header: `sender — <description>:`,')
                )
        );
    expect(dashed).toEqual([]);
});

function render(overrides: Partial<AgentPromptRenderInput>) {
    return renderAgentInstructions({
        agentId: 'agt_prompt_test',
        agentName: 'Orbit',
        homeTimezone: 'UTC',
        initialRole: null,
        machine: 'computer.test',
        runtimeVersion: 'test',
        workspacePath: '/workbench',
        ...overrides,
    });
}
