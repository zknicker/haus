import { expect, test } from 'bun:test';
import manifest from '../../haus-api/haus-agent.json' with { type: 'json' };
import { runAgentCliProcess } from './agent-cli.test-support.ts';

const families = [
    'agent',
    'attachment',
    'channel',
    'claim',
    'drive',
    'inbox',
    'message',
    'profile',
    'reminder',
    'repo',
    'server',
    'skill',
    'trigger',
] as const;

test('every command family help ends with its Manual topic pointer', async () => {
    for (const family of families) {
        const output = await captureStdout([family, '--help']);
        expect(output.trimEnd().split('\n').at(-1)).toStartWith(
            `Details: haus manual get ${family} --intent`
        );
    }
});

test('subcommand help carries the same Manual pointer', async () => {
    const output = await captureStdout(['reminder', 'schedule', '--help']);
    expect(output.trimEnd().split('\n').at(-1)).toStartWith('Details: haus manual get reminder');
});

test('manual help shows example flows and points at the index', async () => {
    const output = await captureStdout(['manual', '--help']);
    expect(output).toContain('Examples:');
    expect(output).toContain('haus manual get reminder --intent');
    expect(output).toContain('haus manual search "claim task"');
    expect(output.trimEnd().split('\n').at(-1)).toStartWith('Details: haus manual get index');
});

test('--version prints the Haus Agent version the release ledger syncs', async () => {
    for (const flag of ['--version', '-v']) {
        const output = await captureStdout([flag]);
        expect(output).toBe(`${manifest.version}\n`);
    }
});

async function captureStdout(argv: string[]) {
    const result = await runAgentCliProcess(argv);
    expect(result.exitCode).toBe(0);
    return result.stdout;
}
