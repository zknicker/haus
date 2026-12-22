import { describe, expect, test } from 'bun:test';
import { planBrowserInvocation, validateBrowserCommand } from './tab-plan.ts';

const firstLabel = 'haus-a4ebd378';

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
            ['tab', 'close', firstLabel],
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
    const tabs = [firstLabel, 'work'];
    const live = [
        { active: false, label: 'work', tabId: 't1' },
        { active: true, label: null, tabId: 't2' },
    ];
    test('keeps live element references, rejects missing targets and resolves owned ids', () => {
        expect(
            planBrowserInvocation(['click', '@e1'], tabs, [
                { active: true, label: 'work', tabId: 't1' },
            ]).preambleArgs
        ).toBeNull();
        expect(() => planBrowserInvocation(['click', '@e1'], tabs, [])).toThrow('gone');
        expect(planBrowserInvocation(['tab', 't1'], tabs, live).runArgs).toEqual(['tab', 'work']);
        expect(() => planBrowserInvocation(['click', '@e1'], tabs, live)).toThrow('fresh snapshot');
        expect(() => planBrowserInvocation(['tab', 't2'], tabs, live)).toThrow();
    });
    test('pins each page operation even after another session takes focus', () => {
        for (const args of [
            ['snapshot'],
            ['click', '#save'],
            ['open', 'about:blank'],
            ['batch', 'read'],
        ]) {
            expect(planBrowserInvocation(args, tabs, live).preambleArgs).toEqual(['tab', 'work']);
        }
    });
    test('a restart with surviving Chrome tabs never recycles the first label', () => {
        const first = planBrowserInvocation(['open', 'about:blank'], [], []);
        const [old] = first.nextTabs;
        expect(first.runArgs).toEqual(['tab', 'new', '--label', old, 'about:blank']);
        const stale = [{ active: true, label: old, tabId: 't9' }];
        for (const args of [['tab', 'new'], ['open', 'about:blank'], ['snapshot']]) {
            const next = planBrowserInvocation(args, [], []);
            const [label] = next.nextTabs;
            expect(label).toBeTruthy();
            expect(label).not.toBe(old);
            expect((next.preambleArgs ?? next.runArgs).slice(0, 4)).toEqual([
                'tab',
                'new',
                '--label',
                label,
            ]);
            expect(() =>
                planBrowserInvocation(['tab', 'close', 't9'], next.nextTabs, stale)
            ).toThrow('opened by this Agent');
        }
        expect(planBrowserInvocation(['tab', 'list'], [], []).nextTabs).toEqual([]);
    });
    test('remembers custom labels and only closes or switches owned tabs', () => {
        expect(planBrowserInvocation(['tab', 'new', '--label', 'work'], [], []).nextTabs).toEqual([
            'work',
        ]);
        expect(planBrowserInvocation(['tab', firstLabel], tabs, live).nextTabs).toEqual([
            'work',
            firstLabel,
        ]);
        expect(planBrowserInvocation(['tab', 'close'], tabs, live)).toMatchObject({
            runArgs: ['tab', 'close', 'work'],
            nextTabs: [firstLabel],
        });
        for (const args of [
            ['tab', 'foreign'],
            ['tab', 'close', 'foreign'],
            ['batch', 'tab t4', 'click @e1'],
        ]) {
            expect(() => planBrowserInvocation(args, tabs, live)).toThrow();
        }
    });
});
