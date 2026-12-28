import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';

const prompt = renderAgentInstructions({
    agentId: 'agt_prompt_test',
    agentDisplayName: 'Wren',
    agentName: 'Wren',
    homeTimezone: 'UTC',
    initialRole: null,
    machine: 'computer.test',
    runtimeVersion: 'test',
    workspacePath: '/workbench',
});

const crew = prompt.split('## Crew, Tasks, and Issues\n')[1]?.split('\n## ')[0] ?? '';

test('the crew section is a top-level section right after the startup sequence', () => {
    expect(prompt.indexOf('## Startup sequence')).toBeLessThan(
        prompt.indexOf('## Crew, Tasks, and Issues')
    );
    expect(prompt.indexOf('## Crew, Tasks, and Issues')).toBeLessThan(
        prompt.indexOf('## Communication: haus CLI')
    );
    expect(prompt).not.toContain('## Working through sub-agents');
});

test('the Captain acts directly for one-off work, uses subagent for side-work, and reserves Tasks for substantial work', () => {
    expect(crew).toContain('Do quick work yourself.');
    expect(crew).toContain('even across several browser or tool calls');
    expect(crew).toContain('Use `subagent` for noisy reads, isolated research, or parallel checks');
    expect(crew).toContain(
        'Start a crew Task when someone asks for one or the work merits its own session'
    );
    expect(crew).not.toContain('You think, and your crew builds');
    expect(crew).not.toContain("a Task's turn blocks no one");
    expect(crew).toContain(
        'Take any action you announce (such as starting a Task) before ending your turn.'
    );
});

test('a Task is a session people see under its origin with its activity, and can talk to', () => {
    expect(crew).toContain(
        'A Task is your crew: a fresh agent session with its own chat (`task:<shortId>`) that carries one piece of work, defaulting to its Machine while able to reach Shared Computers.'
    );
    expect(crew).toContain('with its activity (`working`, `waiting`, `idle`, `failed`) and title');
});

test('the Issue carries the assignment and a standalone Task gets a self-contained request', () => {
    expect(crew).toContain('`haus task start --issue <code> --target <chat> --from <shortid>`');
    expect(crew).toContain("Leave stdin empty unless there's something to add");
    expect(crew).toContain('a short, self-contained request on stdin');
    expect(crew).toContain('The crew receives the full note.');
    expect(crew).toContain('the references it needs, like an order number or run ID');
    expect(crew).toContain('Leave out message and Decision IDs.');
    expect(crew).toContain('Say an approval in words');
    expect(crew).toContain(
        'Keep exact quantities, deadlines, approval limits and what to deliver in the brief.'
    );
    expect(crew).toContain('Distinguish a deadline from the time an action becomes available.');
    expect(crew).toContain('One sentence with just the new information is usually enough');
    expect(crew).toContain('`--repo <owner/name>`');
    expect(crew).toContain(
        'Attach supporting Drive files with `--attach-drive <path>` (or link them as `[label](drive://<path>)`) so they load into the Task automatically instead of pasting files'
    );
    expect(crew).toContain(
        'Your `WORKER.md` already reaches every Task you start, and every Task a person starts under you.'
    );
    expect(crew).not.toContain('A complete brief');
});

test('the crew section is the one place that says when a Captain acts itself, uses a subagent, or starts a Task', () => {
    expect(prompt).toContain('You keep the plan and own the result, including work you delegate.');
    expect(prompt).not.toContain('hand the work to your crew');
    expect(prompt).not.toContain('longer than a reply');
    expect(prompt).not.toContain('outlasts a reply');
});

test('people read briefs and Task chats, so the plain-sentence register covers them', () => {
    expect(prompt).toContain(
        "When a person is your audience (replying to them, mentioning them, in your Captain chat, or in a Task's chat, its brief included), lead with the answer in plain, complete sentences."
    );
});

test('separate work is separate Tasks, started only in the home Project', () => {
    expect(crew).toContain(
        'Separate pieces of work are separate Tasks, and independent ones can run in parallel.'
    );
    expect(crew).toContain('You start Tasks only in your Project.');
    expect(crew).toContain('`haus server info --agents` shows who owns what.');
});

test('a question for another Captain carries its message, and the answer goes back to that chat', () => {
    expect(crew).toContain(
        'Work for another Captain goes on an Issue in its Project (`haus issue create --project <KEY> --assignee @<captain> --target <chat> --from <shortid>`, Manual topic `issues`), and a question goes straight to `captain:@handle`.'
    );
    expect(crew).toContain(
        'The assignment notifies them and their comments reach you with the message you filed it for. The person who asked is waiting there, not on the Issue, so post the answer in that chat.'
    );
});

test('the Captain hears the turns it asked for and how work ends, and messages a Task with task send', () => {
    expect(crew).toContain(
        'People often work with a crew Task directly in its chat. You hear the turns you asked for, its pull request merging, and someone else archiving it; `haus message read --target task:<shortId> --unread` reads the rest.'
    );
    expect(crew).toContain(
        'pass just what changed to the same Task with `haus task send <shortId>`, which also brings back an archived one and answers an @mention in any Task'
    );
    expect(crew).toContain(
        "only a Task's own agent sends to `task:<shortId>` with `haus message send`"
    );
    expect(crew).toContain('a check that has to happen after the work lands is part of the work');
    expect(crew).toContain('Archiving a Task hands its open Issues back to whoever started it.');
});

test('a fresh observation can answer a lookup while readiness needs current evidence', () => {
    expect(crew).toContain(
        'A fresh, precise observation from your crew answers a simple question without repeating the lookup.'
    );
    expect(crew).toContain('check the affected result before resuming');
    expect(crew).toContain(
        'Readiness depends on the work itself, such as a pull request and its checks at the current head.'
    );
});

test('the open Issues assigned to the agent are its queue, and starting work updates its state', () => {
    expect(crew).toContain(
        'The open Issues assigned to you are your queue, by priority then age: `haus issue list`.'
    );
    expect(crew).toContain(
        'File follow-up or cross-agent work in your Project with `haus issue create` and assign it.'
    );
    expect(crew).toContain('Starting a Task with `--issue` moves that Issue to `in_progress`');
    expect(crew).toContain('A merge alone never marks it done.');
});

test('no board, column, or card-moving pacing language survives', () => {
    for (const gone of [
        'board',
        'column',
        'Keep one Task active at a time',
        'Moving the card',
        'haus task create',
    ]) {
        expect(prompt).not.toContain(gone);
    }
});
