import { describe, expect, test } from 'bun:test';
import { agentBrowserIdentity } from './agent-command.ts';
import { planBrowserInvocation, validateBrowserCommand } from './tab-plan.ts';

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
    const tabs = [identity.label, 'work'];
    const live = [
        { active: false, label: 'work', tabId: 't1' },
        { active: true, label: null, tabId: 't2' },
    ];
    test('keeps live element references, rejects missing targets and resolves owned ids', () => {
        expect(
            planBrowserInvocation(['click', '@e1'], identity, tabs, [
                { active: true, label: 'work', tabId: 't1' },
            ]).preambleArgs
        ).toBeNull();
        expect(() => planBrowserInvocation(['click', '@e1'], identity, tabs, [])).toThrow('gone');
        expect(planBrowserInvocation(['tab', 't1'], identity, tabs, live).runArgs).toEqual([
            'tab',
            'work',
        ]);
        expect(() => planBrowserInvocation(['click', '@e1'], identity, tabs, live)).toThrow(
            'fresh snapshot'
        );
        expect(() => planBrowserInvocation(['tab', 't2'], identity, tabs, live)).toThrow();
    });
    test('pins each page operation even after another session takes focus', () => {
        for (const args of [
            ['snapshot'],
            ['click', '#save'],
            ['open', 'about:blank'],
            ['batch', 'read'],
        ]) {
            expect(planBrowserInvocation(args, identity, tabs, live).preambleArgs).toEqual([
                'tab',
                'work',
            ]);
        }
    });
    test('creates a labelled tab before a cold command', () => {
        expect(planBrowserInvocation(['snapshot'], identity, [], []).preambleArgs).toEqual([
            'tab',
            'new',
            '--label',
            identity.label,
        ]);
        expect(planBrowserInvocation(['open', 'about:blank'], identity, [], []).runArgs).toEqual([
            'tab',
            'new',
            '--label',
            identity.label,
            'about:blank',
        ]);
        expect(planBrowserInvocation(['tab', 'list'], identity, [], []).nextTabs).toEqual([]);
    });
    test('remembers custom labels and only closes or switches owned tabs', () => {
        expect(
            planBrowserInvocation(['tab', 'new', '--label', 'work'], identity, [], []).nextTabs
        ).toEqual(['work']);
        expect(
            planBrowserInvocation(['tab', identity.label], identity, tabs, live).nextTabs
        ).toEqual(['work', identity.label]);
        expect(planBrowserInvocation(['tab', 'close'], identity, tabs, live)).toMatchObject({
            runArgs: ['tab', 'close', 'work'],
            nextTabs: [identity.label],
        });
        for (const args of [
            ['tab', 'foreign'],
            ['tab', 'close', 'foreign'],
            ['batch', 'tab t4', 'click @e1'],
        ]) {
            expect(() => planBrowserInvocation(args, identity, tabs, live)).toThrow();
        }
    });
});
