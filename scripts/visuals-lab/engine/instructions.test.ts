import { expect, test } from 'bun:test';
import { renderAgentInstructions } from '../../../packages/agent-prompt/src/index.ts';
import { visualsSentences } from './instructions.mjs';

test('the eval carries the product prompt visuals sentences verbatim', () => {
    const productPrompt = renderAgentInstructions({
        agentId: 'agt_visuals_eval',
        agentDisplayName: 'Juniper',
        agentName: 'Juniper',
        homeTimezone: 'America/Los_Angeles',
        initialRole: null,
        machine: 'computer.test',
        runtimeVersion: 'test',
        workspacePath: '/workbench',
    });

    for (const sentence of visualsSentences) {
        expect(productPrompt).toContain(sentence);
    }
});
