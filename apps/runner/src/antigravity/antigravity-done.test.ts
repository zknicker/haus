import { expect, test } from 'bun:test';
import { AntigravityDone } from './antigravity-done.ts';

const shown = (first: number, last: number) => ({
    content: [
        {
            text: Array.from(
                { length: last - first + 1 },
                (_, index) => `${String(first + index).padStart(6)}\tA line`
            ).join('\n'),
            type: 'text' as const,
        },
    ],
    isError: false,
});
const view = (path: string) => ({ command: 'view', path });
const ok = { content: [{ text: 'ok', type: 'text' as const }], isError: false };

test('reads of one file become one line with the ranges really shown', () => {
    const done = new AntigravityDone();
    done.ran('edit', view('a.txt'), shown(1, 40));
    done.ran('edit', view('a.txt'), shown(200, 239));
    done.ran('edit', view('b.txt'), shown(1, 9));
    done.ran('edit', view('a.txt'), shown(41, 80));
    expect(done.record.lines).toEqual(['read a.txt, lines 1-80, 200-239', 'read b.txt, lines 1-9']);
});

test('a file read again after a command, or on another Computer, gets its own line', () => {
    const done = new AntigravityDone();
    done.ran('edit', view('/a'), shown(1, 2));
    done.ran('edit', { ...view('/a'), computer: 'mini' }, shown(3, 3));
    done.ran('bash', { command: 'change /a' }, ok);
    done.ran('edit', view('/a'), shown(3, 4));
    expect(done.record.lines).toEqual([
        'read /a, lines 1-2',
        'read /a on mini, lines 3-3',
        'bash {"command":"change /a"}',
        'read /a, lines 3-4',
    ]);
});

test('commands, edits, failures and what was written stay in order, each cut short', () => {
    const done = new AntigravityDone();
    done.ran('bash', { command: 'deploy' }, ok);
    done.ran('bash', { command: 'x'.repeat(1000) }, { ...ok, isError: true });
    done.wrote('Deployed\n it.');
    const [deployed, failed, wrote] = done.record.lines;
    expect(deployed).toBe('bash {"command":"deploy"}');
    expect(failed).toMatch(/^bash \{"command":"x+… \(failed\)$/u);
    expect(failed?.length).toBeLessThan(330);
    expect(wrote).toBe('wrote: Deployed it.');
});

test('a hundred reports fit, and a longer record drops its oldest lines', () => {
    const done = new AntigravityDone();
    for (let report = 1; report <= 100; report += 1) {
        done.ran('edit', view(`/work/reports/report-${report}.txt`), shown(1, 240));
    }
    expect(done.record.lines).toHaveLength(100);
    for (let run = 1; run <= 100; run += 1) {
        done.ran('bash', { command: `${run} ${'x'.repeat(200)}` }, ok);
    }
    const { leftOut, lines } = done.record;
    expect(leftOut + lines.length).toBe(200);
    expect(leftOut).toBeGreaterThan(100);
    expect(lines.at(-1)).toContain('"100 x');
    expect(done.record.lines.join('').length).toBeLessThan(8000);
});
