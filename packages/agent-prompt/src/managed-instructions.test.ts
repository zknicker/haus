import { expect, test } from 'bun:test';
import { type AgentPromptRenderInput, renderAgentInstructions } from './managed-instructions.ts';

test('keeps the managed prompt within its reviewed size budget', () => {
    const prompt = renderPrompt({
        homeTimezone: 'America/Los_Angeles',
        connectionChips: ['amazon-product'],
        conversationStyle: 'Terse.',
        initialRole: 'the operator’s right hand',
    });
    expect(prompt.length).toBeLessThanOrEqual(28_222);
});

test('the managed prompt carries no banned term', () => {
    const prompt = renderPrompt().toLowerCase();
    const banned = [
        'thread',
        'dm:@',
        '**',
        'board',
        'column',
        'haus task create',
        'haus ask',
        '## security',
    ];
    expect(banned.filter((term) => prompt.includes(term))).toEqual([]);
});

test('the signature emoji is the only literal emoji in the prompt', () => {
    expect(renderPrompt().match(/\p{Extended_Pictographic}/gu)).toEqual(['👀']);
});

test('the initial role renders only when set', () => {
    expect(renderPrompt()).not.toContain('Your initial role:');
    expect(renderPrompt({ initialRole: 'Release lead.' })).toContain(
        'Your initial role: Release lead. This may evolve.'
    );
});

test('the runtime context names the agent by handle and its Machine', () => {
    expect(renderPrompt({ agentName: 'Marlow', machine: 'your default Computer' })).toContain(
        '- Agent: @Marlow (agt_prompt_test)\n- Machine: your default Computer\n'
    );
});

function renderPrompt(overrides: Partial<AgentPromptRenderInput> = {}) {
    return renderAgentInstructions({
        agentId: 'agt_prompt_test',
        agentName: 'Wren',
        homeTimezone: 'UTC',
        initialRole: null,
        machine: 'computer.test',
        runtimeVersion: 'test',
        workspacePath: '/workbench',
        ...overrides,
    });
}
