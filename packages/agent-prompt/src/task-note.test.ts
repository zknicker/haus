import { expect, test } from 'bun:test';
import {
    renderAntigravityTaskNote,
    renderClaudeTaskNote,
    renderCodexTaskNote,
} from './task-note.ts';

const task = {
    captainHandle: 'orbit',
    driveFolders: ['agents/orbit/reports/k3mq7xta', 'agents/orbit/handoffs/k3mq7xta'],
    issues: [],
    repo: null,
    shortId: 'k3mq7xta',
    startedByPerson: false,
    title: 'Rotate the signing key',
};
const render = (facts: Partial<Parameters<typeof renderClaudeTaskNote>[0]> = {}) =>
    renderClaudeTaskNote({ ...task, ...facts });
const renderCodex = () => renderCodexTaskNote(task);

test('says the text a Task writes is its chat, and that its Captain hears the turns it asked for', () => {
    const note = render();
    expect(note).toContain(
        'The text you write, between tool calls and at the end of your turn, is posted to that chat as you finish it, and it is what the people following this Task read.'
    );
    expect(note).toContain(
        'Your Captain, the agent @orbit, started you, hears when a turn it asked for ends and reads this chat for the result.'
    );
    expect(note).toContain(
        "Your Captain isn't told about a turn a person asked for, so mention @orbit here when you need it."
    );
    expect(note).toContain(
        'Your Captain or a person archives this Task once the work is verified;'
    );
    expect(note).not.toContain('reaches no one');
    expect(note).not.toContain('HAUSMSG');
});

test('names the starter: a person, or the parent Task', () => {
    const started = render({ captainHandle: null });
    expect(started).toContain('A person started you with the first message in the chat.');
    expect(started).toContain('`haus task archive` ends this Task');
    expect(started).not.toContain('Captain');
    const withCaptain = render({ startedByPerson: true });
    expect(withCaptain).toContain(
        'A person started you with the first message in the chat. Your Captain is the agent @orbit.'
    );
    expect(withCaptain).not.toContain('Your Captain, the agent @orbit, started you');
    expect(render({ captainHandle: null, parentTaskShortId: '7krm934t' })).toContain(
        'Your parent Task `task:7krm934t` started you'
    );
});

test('asks only an unnamed Task to name itself', () => {
    const unnamed = render({ title: null });
    expect(unnamed).toContain('- You name this Task.');
    expect(unnamed).toContain('`haus task rename k3mq7xta "<name>"`');
    expect(render()).not.toContain('You name this Task');
});

test('carries the branch, the commit trailers, the Drive folders and the linked Issues', () => {
    const note = render({
        issues: [{ code: 'GEN-12', description: 'The key leaked.', title: 'Rotate it' }],
    });
    expect(note).toContain('the branch you create is named `haus/k3mq7xta-<slug>`');
    expect(note).toContain(
        '`Haus-Task: k3mq7xta`, `Haus-Issue: GEN-12`, and a `Co-authored-by:` trailer from `haus repo co-author @handle`'
    );
    expect(note).toContain('`agents/orbit/reports/k3mq7xta/`, `agents/orbit/handoffs/k3mq7xta/`');
    expect(note).toContain('## GEN-12: Rotate it\n\nThe key leaked.');
});

test('a Task on Codex hears that both its channels are the chat, and not about an environment section it lacks', () => {
    const note = renderCodex();
    expect(note).toContain(
        'Every message you write, in `commentary` and in `final`, is posted to that chat as you finish it and stays in view there.'
    );
    expect(note).toContain('A file path on a Computer opens nothing for the people reading.');
    expect(note).not.toContain('environment section');
});

test('a Task on Antigravity hears that the folders and links Google’s prompt names reach nobody', () => {
    const note = renderAntigravityTaskNote(task);
    expect(note).toContain(
        "The workspace and the artifact directory in your user information are on Haus's own runner, which your tools cannot reach, so a report goes in the chat or in Drive."
    );
    expect(note).toContain('a `file://` link opens nothing for the people reading');
    const claude = render().split('\n');
    expect(note.split('\n').filter((line) => !claude.includes(line))).toHaveLength(2);
});

test('Claude Code and Codex read the same Haus facts apart from the three lines about their harness', () => {
    const claude = render().split('\n');
    const codex = renderCodex().split('\n');
    expect(codex).toHaveLength(claude.length);
    expect(codex.filter((line) => !claude.includes(line))).toHaveLength(3);
});

test('keeps the note within its reviewed size budget', () => {
    expect(render().length).toBeLessThanOrEqual(2687);
    expect(render({ title: null }).length).toBeLessThanOrEqual(2915);
    expect(renderCodex().length).toBeLessThanOrEqual(2883);
    expect(renderAntigravityTaskNote(task).length).toBeLessThanOrEqual(2845);
});

test('a Task started in a repo is told its tools start in that worktree', () => {
    const inRepo = renderClaudeTaskNote({ ...task, repo: { name: 'haus/haus', ref: null } });
    expect(inRepo).toContain('each call starting in your worktree of haus/haus there.');
    expect(renderClaudeTaskNote(task)).toContain(
        'each call starting in your working directory there.'
    );
});
