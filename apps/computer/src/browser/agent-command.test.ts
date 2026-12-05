import { describe, expect, test } from 'bun:test';
import {
    agentBrowserIdentity,
    planBrowserInvocation,
    validateBrowserCommand,
} from './agent-command.ts';

const identity = agentBrowserIdentity('/srv/browser', 'agt_123');

describe('validateBrowserCommand', () => {
    test('allows modern agent-browser page and interaction commands', () => {
        for (const args of [
            ['open', 'https://example.com'],
            ['snapshot', '-i'],
            ['read'],
            ['keyboard', 'type', 'hello'],
            ['mouse', 'move', '100', '200'],
            ['focus', '@e1'],
            ['upload', '@e2', '/tmp/photo.png'],
            ['download', '@e3', '/tmp/report.csv'],
            ['drag', '@e1', '@e4'],
            ['batch', 'click @e1', 'snapshot -i'],
            ['tab', 'list'],
            ['tab', 'new', '--label', 'work', 'https://example.com'],
            ['tab', 'close', identity.label],
        ]) {
            expect(() => validateBrowserCommand(args)).not.toThrow();
        }
    });

    test('blocks lifecycle commands, connection flags, and --all', () => {
        for (const args of [
            [],
            ['--help'],
            ['close'],
            ['connect', 'ws://127.0.0.1:9222'],
            ['daemon', 'stop'],
            ['mcp'],
            ['install'],
            ['snapshot', '--cdp', 'ws://127.0.0.1:9222'],
            ['open', '--session=other', 'https://example.com'],
            ['open', '--profile', '/tmp/p', 'https://example.com'],
            ['tab', 'close', '--all'],
            ['snapshot', '-p', 'cloud'],
        ]) {
            expect(() => validateBrowserCommand(args)).toThrow(
                'Use a browser page command. Connection overrides and browser-wide lifecycle commands are not allowed.'
            );
        }
    });
});

describe('planBrowserInvocation', () => {
    test('turns a cold simple open into an atomic labeled tab new', () => {
        expect(planBrowserInvocation(['open', 'https://example.com'], identity, false)).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab', 'new', '--label', identity.label, 'https://example.com'],
        });
    });

    test('prepends a labeled tab new before other cold commands so Chrome active tab is never hijacked', () => {
        expect(planBrowserInvocation(['snapshot', '-i'], identity, false)).toEqual({
            nextOwnedTab: true,
            preambleArgs: ['tab', 'new', '--label', identity.label],
            runArgs: ['snapshot', '-i'],
        });
    });

    test('labels a cold tab new automatically unless the caller already passed --label', () => {
        expect(
            planBrowserInvocation(['tab', 'new', 'https://example.com'], identity, false)
        ).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab', 'new', '--label', identity.label, 'https://example.com'],
        });
        expect(
            planBrowserInvocation(
                ['tab', 'new', '--label', 'custom', 'https://example.com'],
                identity,
                false
            )
        ).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab', 'new', '--label', 'custom', 'https://example.com'],
        });
    });

    test('leaves read-only tab list untouched without creating a blank tab', () => {
        expect(planBrowserInvocation(['tab', 'list'], identity, false)).toEqual({
            nextOwnedTab: false,
            preambleArgs: null,
            runArgs: ['tab', 'list'],
        });
        expect(planBrowserInvocation(['tab'], identity, true)).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab'],
        });
    });

    test('runs commands directly once the session owns its tab and clears ownership when closing it', () => {
        expect(planBrowserInvocation(['read'], identity, true)).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['read'],
        });
        expect(planBrowserInvocation(['tab', 'close', identity.label], identity, true)).toEqual({
            nextOwnedTab: false,
            preambleArgs: null,
            runArgs: ['tab', 'close', identity.label],
        });
        expect(planBrowserInvocation(['tab', 'close', 'other-tab'], identity, true)).toEqual({
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab', 'close', 'other-tab'],
        });
    });
});
