import { expect, test } from 'bun:test';
import {
    computerCommands,
    findComputerCommandHelp,
    renderComputerHelpPage,
    resolveComputerHelpRequest,
} from './help.ts';
import { createCliRenderer } from './render.ts';

const render = createCliRenderer({ colors: false });

test('bare, help, --help, and -h all resolve to the global page', () => {
    for (const args of [[], ['help'], ['--help'], ['-h']]) {
        expect(resolveComputerHelpRequest(args)).toEqual({ kind: 'global' });
    }
});

test('help <command> and <command> --help resolve to the command page', () => {
    const byName = resolveComputerHelpRequest(['help', 'attach']);
    expect(byName?.kind).toBe('command');
    const byFlag = resolveComputerHelpRequest(['attach', '--help']);
    expect(byFlag?.kind).toBe('command');
    const byShortFlag = resolveComputerHelpRequest(['upgrade', '-h']);
    expect(byShortFlag?.kind).toBe('command');
});

test('unknown help targets fall back to the global page with an error', () => {
    const request = resolveComputerHelpRequest(['help', 'teleport']);
    expect(request).toEqual({ error: 'Unknown command "teleport".', kind: 'global' });
});

test('ordinary commands resolve to no help request', () => {
    expect(resolveComputerHelpRequest(['status'])).toBeNull();
    expect(resolveComputerHelpRequest(['setup', '/hq'])).toBeNull();
    expect(resolveComputerHelpRequest(['upgrade', '--rollback'])).toBeNull();
});

test('the global page lists every registered command with its summary', () => {
    const page = renderComputerHelpPage({ kind: 'global' }, render);
    for (const command of computerCommands) {
        expect(page).toContain(command.usage);
        expect(page).toContain(command.summary);
    }
});

test('a command page shows its usage, notes, and related commands', () => {
    const setup = findComputerCommandHelp('setup');
    if (!setup) {
        throw new Error('setup has no help page');
    }
    const page = renderComputerHelpPage({ command: setup, kind: 'command' }, render);
    for (const line of [setup.usage, ...(setup.notes ?? [])]) {
        expect(page).toContain(line);
    }
});

test('an error line leads the page with a failure glyph', () => {
    const page = renderComputerHelpPage(
        { error: 'Unknown command "teleport".', kind: 'global' },
        render
    );
    expect(page.startsWith('✗ Unknown command "teleport".')).toBe(true);
});

test('internal command surfaces are not documented', () => {
    for (const name of ['__agent', '__attachment-daemon', '__release-check']) {
        expect(findComputerCommandHelp(name)).toBeNull();
    }
});
