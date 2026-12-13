import { expect, test } from 'bun:test';
import { parseEvalArgs, schedule } from './args.mjs';
test('discovery and offline review need no stack', () => {
    expect(parseEvalArgs([])).toEqual({ list: true });
    expect(parseEvalArgs(['--regrade', 'saved'])).toEqual({ regrade: 'saved' });
    for (const args of [
        ['look'],
        ['--list', 'code'],
        ['lookup', '--passes', '0'],
        ['code', '--model', 'codex'],
        ['code', '--baseline', '--all'],
    ]) {
        expect(() => parseEvalArgs(args)).toThrow();
    }
});
test('one targeted pass, paired comparisons and a matched memory control', () => {
    expect(schedule(parseEvalArgs(['lookup']))).toEqual([
        { scenario: 'lookup', build: 'change', pass: 1 },
    ]);
    expect(
        schedule(parseEvalArgs(['readiness', '--baseline', 'origin/main'])).map(
            (slot) => slot.build
        )
    ).toEqual(['baseline', 'change', 'change', 'baseline', 'baseline', 'change']);
    expect(schedule(parseEvalArgs(['memory'])).map((slot) => slot.scenario)).toEqual([
        'memory',
        'memory-control',
    ]);
});
