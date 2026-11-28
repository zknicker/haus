import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';

const prompt = renderAgentInstructions({
    agentId: 'agt_efficiency',
    agentName: 'Marlow',
    homeTimezone: 'America/New_York',
    initialRole: null,
    machine: 'computer.test',
    runtimeVersion: 'test',
    workspacePath: '/workspace',
});

test('memory arrives in the turn input under a cap, with no re-read ritual (ADR 0052)', () => {
    expect(prompt).toContain(
        '1. Read the input supplied for this turn. `MEMORY.md` (in `drive/agents/Marlow/`) arrives in your turn input whenever it changed'
    );
    expect(prompt).toContain('live in Drive at `drive/agents/Marlow/` inside your workspace');
    expect(prompt).toContain('kept under 8,000 characters (Haus cuts longer files)');
    expect(prompt).toContain(
        'Haus puts `MEMORY.md` in your turn input whenever it changed, and again after context compression'
    );
    expect(prompt).toContain('keep `Active Context` current so `MEMORY.md` alone restores');
    expect(prompt).not.toContain('Re-read MEMORY.md');
});

test('routes what people say to the file or record where it is true (ADR 0054 decisions 7 and 10)', () => {
    expect(prompt).toContain(
        'Put what people tell you where it is true: a rule someone sets for you ("from now on...") in `AGENTS.md` beside `MEMORY.md`, a rule for every Task you start in `WORKER.md` there, a procedure in a skill (`haus skill create`), a preference you notice in passing or a lesson in `MEMORY.md`, and a change to the work on its Issue.'
    );
    expect(prompt).toContain('Manual topic `rules` covers both rule files.');
    expect(prompt).toContain(
        '## Standing Preferences\n<preferences people show in passing: terse imperative lines; rules people set live in AGENTS.md and WORKER.md>'
    );
    expect(prompt).toContain('recording a preference without using it is not continuity');
});
