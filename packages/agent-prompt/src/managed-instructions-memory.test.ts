import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';

const prompt = renderAgentInstructions({
    agentId: 'agt_efficiency',
    agentDisplayName: 'Marlow',
    agentName: 'Marlow',
    homeTimezone: 'America/New_York',
    initialRole: null,
    machine: 'computer.test',
    runtimeVersion: 'test',
    workspacePath: '/workspace',
});

test('memory arrives in the turn input under a limit, with no re-read ritual (ADR 0052)', () => {
    expect(prompt).toContain(
        '1. Read the input supplied for this turn. `MEMORY.md` (in `drive/agents/Marlow/`) arrives in your turn input whenever it changed'
    );
    expect(prompt).toContain('live in Drive at `drive/agents/Marlow/` inside your workspace');
    expect(prompt).toContain('warns as it nears its 16,000-character limit');
    expect(prompt).toContain(
        'Haus puts it in your turn input whenever it changed, and again after context compression'
    );
    expect(prompt).toContain('keep `Active Context` current so `MEMORY.md` alone restores');
    expect(prompt).not.toContain('Re-read MEMORY.md');
});

test('MEMORY.md is an index of one-line pointers, and notes hold one subject each (ADR 0065)', () => {
    expect(prompt).toContain('`MEMORY.md` is the index every session starts from.');
    expect(prompt).toContain(
        "one-line pointers that say when to read each note, never the note's content"
    );
    expect(prompt).toContain('- notes/<subject>.md: read when <situation>');
    expect(prompt).toContain('`notes/` keeps one file per subject, around 4 KB.');
    expect(prompt).toContain('the fact or rule and its reason, not the story');
    expect(prompt).toContain('edit or remove the old line in the same write');
    expect(prompt).toContain(
        'a fresh session would otherwise have to ask again and it will still be true in a month'
    );
    expect(prompt).not.toContain('terse');
});

test('routes what people say to the file or record where it is true (ADR 0054 decisions 7 and 10)', () => {
    expect(prompt).toContain(
        'Put what people tell you where it is true: a rule someone sets for you ("from now on...") in `AGENTS.md` beside `MEMORY.md`, a rule for every Task you start in `WORKER.md` there, a procedure in a skill (`skills/<name>/SKILL.md` there), a preference you notice in passing in `MEMORY.md`, a lesson in the note for its subject, and a change to the work on its Issue.'
    );
    expect(prompt).toContain('Manual topic `rules` covers both rule files.');
    expect(prompt).toContain(
        '## Standing Preferences\n<one line each: preferences people show in passing; rules people set live in AGENTS.md and WORKER.md>'
    );
    expect(prompt).toContain('recording a preference without using it is not continuity');
});
