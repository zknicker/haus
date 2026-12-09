import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';

const prompt = renderAgentInstructions({
    agentId: 'agt_prompt_test',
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
    expect(
        crew
            .trimStart()
            .startsWith(
                'You have three ways to do work: act directly with your own tools, call `subagent` for focused side-work inside your turn, or start a crew Task to run substantial work in parallel.'
            )
    ).toBe(true);
    expect(crew).toContain('Handle one-off lookups, edits, and short multi-step requests directly');
    expect(crew).toContain('Use `subagent` for noisy reads, isolated research, or parallel checks');
    expect(crew).toContain(
        'Reserve crew Tasks for substantial, longer-running work (coding and pull requests, larger data deep dives, reports, or multi-step workstreams)'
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
    expect(crew).toContain(
        'with its activity (`working`, `waiting`, `idle`, `failed`) and newest messages'
    );
});

test('a Task starts with its brief on stdin, a concise plain-sentence note that attaches Drive files instead of pasting them', () => {
    expect(crew).toContain(
        'Start a Task with its brief on stdin: `haus task start --title <text> --target <chat> --from <shortid> < brief`, adding `--issue <code>`, `--repo <owner/name>`, or `--attach-drive <path>` when it has them.'
    );
    expect(crew).toContain('The brief is the first message in a chat people read too');
    expect(crew).toContain(
        'plain sentences with normal spacing, never compressed shorthand: what is wanted, what done looks like, what is decided or off-limits, and any IDs or links it needs.'
    );
    expect(crew).toContain(
        'Attach supporting Drive files with `--attach-drive <path>` (or link them as `[label](drive://<path>)`) so they load into the Task automatically instead of pasting files'
    );
    expect(crew).toContain('so never repeat it. Inside that brief, the Task decides.');
    expect(crew).not.toContain('A complete brief');
});

test('the crew section is the one place that says when a Captain acts itself, uses a subagent, or starts a Task', () => {
    expect(prompt).toContain(
        'handle one-off work directly, use subagents for focused side-work, hand substantial work to your crew'
    );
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
    expect(crew).toContain(
        'Work you need from another Project is an Issue filed there and assigned to the Captain who owns it (`haus issue create --project <KEY> --assignee @<captain>`, Manual topic `issues`); the assignment notifies them, and you hear their comments.'
    );
});

test('the Captain hears crew turns end, reads their chats, and messages a Task with task send', () => {
    expect(crew).toContain(
        "You hear when a crew Task's turn ends; `haus message read --target task:<shortId> --unread` reads what is new in its chat."
    );
    expect(crew).toContain('The person who asked talks to you.');
    expect(crew).toContain(
        'Message a Task with `haus task send <shortId>`, which also brings back an archived one'
    );
    expect(crew).toContain(
        "only a Task's own agent sends to `task:<shortId>` with `haus message send`"
    );
    expect(crew).toContain('a check that has to happen after the work lands is part of the work');
    expect(crew).toContain('Archiving a Task hands its open Issues back to you.');
});

// Capy prompt v2 item 5: a crew Task's "done" is its account; the work shows readiness.
test('a crew Task saying done is its own account, and the work itself shows readiness', () => {
    expect(crew).toContain(
        'A Task saying it is done is its own account: the work itself, such as a pull request and its checks at the head, shows whether it is ready.'
    );
});

test('the open Issues assigned to the agent are its queue, and only an update moves one', () => {
    expect(crew).toContain(
        'The open Issues assigned to you are your queue, by priority then age: `haus issue list`.'
    );
    expect(crew).toContain(
        'File follow-up or cross-agent work in your Project with `haus issue create` and assign it.'
    );
    expect(crew).toContain(
        "Only `haus issue update <code> --state <state>` changes an Issue's state"
    );
    expect(crew).toContain('nothing moves it automatically');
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
