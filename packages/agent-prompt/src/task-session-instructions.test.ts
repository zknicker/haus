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
    startedByPerson: false,
    title: 'Rotate the signing key',
};

test('a crew Task works in its one chat, defaults to its Machine while reaching Shared Computers, and its Captain reads it when a turn ends', () => {
    const prompt = renderTaskInstructions({ ...base, task });
    expect(prompt).toContain(
        'You are a Haus Task: one agent session with its own chat, `task:k3mq7xta`, working on one piece of work, "Rotate the signing key". Your Captain @orbit started you as crew.'
    );
    expect(prompt).toContain(
        '- Machine: your default Computer (run `haus computer list` for names and status)'
    );
    expect(prompt).toContain(
        '- Your Machine is your default Computer; pass `computer` on a tool call to run it on any Shared Computer you can reach (`haus computer list`).'
    );
    expect(prompt).toContain('- Computers: `haus computer list`');
    expect(prompt).toContain(
        'Post there with `haus message send --target task:k3mq7xta` using a quoted heredoc on stdin'
    );
    expect(prompt).toContain(
        '- Your Captain and the people following this Task read its chat. They read your messages, not your tool calls'
    );
    expect(prompt).toContain(
        'lead with the finding, then any material caveat, then your ask if you have one. Link detailed evidence.'
    );
    expect(prompt).toContain(
        'Omit routine logs, command narration and check inventories unless they explain a blocker or change the decision.'
    );
    expect(prompt).toContain('write inline references bare');
    expect(prompt).toContain(
        'End every commit with `Haus-Task: k3mq7xta`, plus a `Co-authored-by:` trailer from `haus repo co-author @handle` for the person who asked.'
    );
    expect(prompt).toContain(
        'Haus checks out haus/haus at main for you when your session starts; your first input says where.'
    );
    expect(prompt).toContain(
        'write deliverables to Drive with `haus drive write <path> --from <file>` under `agents/orbit/reports/k3mq7xta/`, `agents/orbit/renders/k3mq7xta/`, `agents/orbit/handoffs/k3mq7xta/`, citing the link it prints.'
    );
    expect(prompt).toContain(
        "Whoever wrote to you last, your Captain or a person, is steering you and reads your chat for what you did. Your Captain isn't told about turns a person steers, so mention @orbit in your chat when you need it."
    );
    expect(prompt).toContain(
        "When something needs a specific person's decision, ask them in your chat with `haus decision ask`, one Decision per thing (a choice only they can make, an approval, or work ready for their sign-off), with a short question, one-line options, and your recommendation; their answer wakes you. What you can settle yourself you just do; anything else for people is an ordinary message. `haus task attach-pr k3mq7xta <url>` attaches each pull request you open."
    );
    expect(prompt).toContain(
        '- Your Captain or a person archives you once your work is verified; run `haus task archive` only when one of them asks.'
    );
    expect(prompt).toContain("Irreversible actions wait for a person's explicit yes.");
    expect(prompt).toContain('Credentials follow human intent');
    expect(prompt).toContain(
        "haus message send --target task:k3mq7xta <<'HAUSMSG'\nMessage body here.\nHAUSMSG"
    );
    expect(prompt).not.toContain('haus task report');
    expect(prompt).not.toContain('MEMORY.md');
    expect(prompt).not.toContain('## Your Issues');
    expect(prompt).not.toContain('**');
});

test('a Task a person started is read by its starter, has no Captain, and archives itself', () => {
    const prompt = renderTaskInstructions({
        ...base,
        task: {
            ...task,
            captainHandle: null,
            driveFolders: ['projects/GEN/tasks/k3mq7xta'],
            repo: null,
            startedByPerson: true,
        },
    });
    expect(prompt).toContain(
        'A person started you; their first message in your chat is your brief.'
    );
    expect(prompt).toContain(
        'Whoever started you reads your chat. Your last message in a turn says where the work stands, with links.'
    );
    expect(prompt).toContain(
        '- The people following this Task read its chat. They read your messages, not your tool calls'
    );
    expect(prompt).toContain('under `projects/GEN/tasks/k3mq7xta/`');
    expect(prompt).toContain(
        '`haus task archive` archives you when the work is finished or unneeded: your session ends, any open Issues assigned to you return to whoever started you'
    );
    expect(prompt).not.toContain('Captain');
    expect(prompt).not.toContain('Haus checks out');
});

test('a Task a person started under a Captain names both and says how to reach the Captain', () => {
    const prompt = renderTaskInstructions({ ...base, task: { ...task, startedByPerson: true } });
    expect(prompt).toContain(
        'A person started you; their first message in your chat is your brief. Your Captain is @orbit.'
    );
    expect(prompt).not.toContain('started you as crew');
    expect(prompt).toContain('- The people following this Task read its chat.');
    expect(prompt).toContain('so mention @orbit in your chat when you need it.');
});

test('a Task working an Issue carries its code, title and description, and its trailer', () => {
    const prompt = renderTaskInstructions({
        ...base,
        task: {
            ...task,
            issues: [{ code: 'GEN-12', description: 'The key leaked.', title: 'Rotate it' }],
        },
    });
    expect(prompt).toContain('## Your Issues');
    expect(prompt).toContain(
        'These Issues describe your work. Your chat adds any further instructions.'
    );
    expect(prompt).toContain('Starting a Task with `--issue` moves that Issue to `in_progress`');
    expect(prompt).toContain('### GEN-12: Rotate it\n\nThe key leaked.');
    expect(prompt).toContain(
        'worktree of any repo `haus repo list` names, made with `haus repo checkout <owner/name>`, on the branch `haus/k3mq7xta-<slug>`'
    );
    expect(prompt).toContain(
        '`Haus-Task: k3mq7xta` and `Haus-Issue: GEN-12`, plus a `Co-authored-by:` trailer'
    );
});

test('a child reports to its parent without claiming a Captain or a human starter', () => {
    const prompt = renderTaskInstructions({
        ...base,
        task: { ...task, captainHandle: null, parentTaskShortId: '7krm934t' },
    });
    expect(prompt).toContain('Your parent task:7krm934t');
    expect(prompt).toContain('Your parent hears when a turn it asked for ends');
    expect(prompt).not.toContain('A person started you');
    expect(prompt).not.toContain('Captain');
    expect(prompt).toContain('haus task start --title');
    expect(prompt).toContain('its own ID, branch and trailers');
    expect(prompt).toContain('for your commits alone');
    expect(prompt).toContain('tools.search({query})');
    expect(prompt).toContain('takes just the change on stdin');
    expect(prompt).toContain('haus task send <id>');
});

test('a Task nobody named names itself, and its prompt stays the same once it has', () => {
    const prompt = renderTaskInstructions({ ...base, task: { ...task, title: null } });
    expect(prompt).toContain('working on one piece of work. Your Captain');
    expect(prompt).toContain('- You name this Task.');
    expect(prompt).toContain('`haus task rename k3mq7xta "<name>"`');
    expect(prompt).toContain("a few words, in the form the team's rules set for titles.");
});

test('a Task with a chosen name is not asked to name itself', () => {
    expect(renderTaskInstructions({ ...base, task })).not.toContain('You name this Task');
});

test('keeps the Task prompt within its reviewed size budget', () => {
    expect(renderTaskInstructions({ ...base, task }).length).toBeLessThanOrEqual(4494);
    expect(
        renderTaskInstructions({ ...base, task: { ...task, title: null } }).length
    ).toBeLessThanOrEqual(4703);
});
