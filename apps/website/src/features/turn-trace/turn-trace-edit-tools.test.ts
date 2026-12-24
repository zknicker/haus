import { expect, test } from 'bun:test';
import type { AgentExecutionJournalTool } from '@haus/api';
import { hasCallBody } from './turn-trace-call-body.tsx';
import { classifyTraceTool } from './turn-trace-tool-model.ts';

function call(toolName: string, input: Record<string, string | string[]>) {
    return classifyTraceTool({
        input,
        startedAt: '2026-12-24T10:00:00.000Z',
        status: 'completed',
        toolCallId: 'call-1',
        toolName,
    } satisfies AgentExecutionJournalTool);
}

test('a text editor call reads as the file it viewed, wrote or edited', () => {
    const editor = 'str_replace_based_edit_tool';
    const path = 'apps/x.ts';
    expect(call(editor, { command: 'view', path }).label).toBe('Read x.ts');
    const created = call(editor, { command: 'create', file_text: 'hello', path });
    expect([created.label, created.content]).toEqual(['Wrote x.ts', 'hello']);
    const edited = call(editor, {
        command: 'str_replace',
        new_str: 'after',
        old_str: 'before',
        path,
    });
    expect([edited.label, edited.oldText, edited.newText]).toEqual([
        'Edited x.ts',
        'before',
        'after',
    ]);
});

test('a patch names the file it touched and keeps both sides of each change', () => {
    const one = call('apply_patch', {
        input: [
            '*** Begin Patch',
            '*** Update File: apps/x.ts',
            '@@ export',
            ' const a = 1;',
            '-const b = 2;',
            '+const b = 3;',
            '*** End Patch',
        ].join('\n'),
    });
    expect([one.label, one.target?.path]).toEqual(['Edited x.ts', 'apps/x.ts']);
    expect(one.patchFiles).toEqual([
        {
            after: 'const a = 1;\nconst b = 3;',
            before: 'const a = 1;\nconst b = 2;',
            change: 'update',
            movedFrom: null,
            path: 'apps/x.ts',
        },
    ]);
    const many = call('apply_patch', {
        input: '*** Begin Patch\n*** Add File: a.ts\n+one\n*** Delete File: b.ts\n*** End Patch',
    });
    expect([many.label, many.target]).toEqual(['Edited 2 files', null]);
});

test('a patch counts a file once, names a move by both ends, and shows a delete without a diff', () => {
    const patch = (...lines: string[]) =>
        call('apply_patch', {
            input: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n'),
        });
    const twice = patch(
        '*** Update File: a.ts',
        '-one',
        '+two',
        '*** Update File: a.ts',
        '-three',
        '+four'
    );
    expect([twice.label, twice.patchFiles.map((file) => file.after)]).toEqual([
        'Edited a.ts',
        ['two\nfour'],
    ]);
    const moved = patch('*** Update File: a.ts', '*** Move to: b.ts', '-one', '+two');
    expect([moved.label, moved.target?.path]).toEqual(['Moved a.ts to b.ts', 'b.ts']);
    const deleted = patch('*** Delete File: a.ts');
    expect([deleted.label, hasCallBody(deleted)]).toEqual(['Deleted a.ts', false]);
});

test('a command reads as what its Agent said it does, with the command kept for the body', () => {
    const command = 'mkdir -p out && bun test apps/website';
    const told = call('bash', { command, description: 'Run the App tests' });
    expect([told.label, told.command]).toEqual(['Run the App tests', command]);
    const pushed = call('bash', { command: 'bun test && git push', description: 'Run the tests' });
    expect([pushed.label, pushed.extraCommands]).toEqual(['Run the tests', 1]);
    expect(call('bash', { command: 'haus task list', description: 'List Tasks' }).label).toBe(
        call('bash', { command: 'haus task list' }).label
    );
});

test('a command sent as separate arguments reads like the same command typed out', () => {
    expect(call('shell', { command: ['bash', '-lc', 'bun test'] }).label).toBe('Ran bun test');
});
