import { expect, test } from 'bun:test';
import { runnerMachineFacts } from './runner-text.ts';
import { renderTaskInstructions } from './task-session-instructions.ts';

const base = {
    agentId: 'agt_task_prompt',
    machine: runnerMachineFacts.machine,
    runtimeVersion: 'test',
    workspacePath: '/workbench',
};
const task = {
    captainHandle: 'orbit',
    driveFolders: [
        'agents/orbit/reports/k3mq7xta',
        'agents/orbit/renders/k3mq7xta',
        'agents/orbit/handoffs/k3mq7xta',
    ],
    issues: [],
    repo: { name: 'haus/haus', ref: 'main' },
    shortId: 'k3mq7xta',
    title: 'Rotate the signing key',
};

test('a crew Task names its chat, title, Captain, repo, and Drive folders', () => {
    const prompt = renderTaskInstructions({ ...base, task });
    expect(prompt).toContain(
        'one agent session with its own chat, `task:k3mq7xta`, working on one piece of work, "Rotate the signing key". Your Captain @orbit started you as crew'
    );
    expect(prompt).toContain('Haus checks out haus/haus at main for you');
    expect(prompt).toContain(
        'under `agents/orbit/reports/k3mq7xta/`, `agents/orbit/renders/k3mq7xta/`, `agents/orbit/handoffs/k3mq7xta/`,'
    );
    expect(prompt).not.toContain('## Your Issues');
    expect(prompt).not.toContain('**');
});

test('a Task a person started has no Captain and no repo checkout', () => {
    const prompt = renderTaskInstructions({
        ...base,
        task: {
            ...task,
            captainHandle: null,
            driveFolders: ['projects/GEN/tasks/k3mq7xta'],
            repo: null,
        },
    });
    expect(prompt).toContain('under `projects/GEN/tasks/k3mq7xta/`');
    expect(prompt).not.toContain('Captain');
    expect(prompt).not.toContain('Haus checks out');
});

test('a Task working an Issue carries its code, title, description, and trailer', () => {
    const prompt = renderTaskInstructions({
        ...base,
        task: {
            ...task,
            issues: [{ code: 'GEN-12', description: 'The key leaked.', title: 'Rotate it' }],
        },
    });
    expect(prompt).toContain('## Your Issues');
    expect(prompt).toContain('### GEN-12: Rotate it\n\nThe key leaked.');
    expect(prompt).toContain('`Haus-Task: k3mq7xta` and `Haus-Issue: GEN-12`');
});

test('keeps the Task prompt within its reviewed size budget', () => {
    expect(renderTaskInstructions({ ...base, task }).length).toBeLessThanOrEqual(4325);
});
