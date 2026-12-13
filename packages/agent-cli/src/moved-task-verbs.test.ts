import { expect, test } from 'bun:test';
import { runAgentCliProcess } from './agent-cli.test-support.ts';

const flags = '--target <target> --number <n>';
const tail = '`haus task` is now Tasks.';

test.each([
    ['claim', 'haus claim'],
    ['unclaim', 'haus claim release'],
    ['unassign', 'haus claim unassign'],
])('haus task %s still fails and names %s', async (verb, replacement) => {
    const { exitCode, stderr } = await runAgentCliProcess([
        'task',
        verb,
        '--target',
        '#general',
        '--number',
        '7',
    ]);
    expect(exitCode).toBe(2);

    expect(stderr).toContain(`Unknown task command '${verb}'.`);
    expect(stderr).toContain(`Claims moved: use \`${replacement} ${flags}\`. ${tail}\n`);
});

test.each([
    [['task', 'claimm']],
    [['claim', 'claim']],
    [['claim', 'unclaim']],
    [['reminder', 'claim']],
])('%j gets no moved-claims line', async (argv) => {
    const { exitCode, stderr } = await runAgentCliProcess(argv);
    expect(exitCode).toBe(2);

    expect(stderr).toContain('Unknown ');
    expect(stderr).not.toContain('Claims moved');
});
