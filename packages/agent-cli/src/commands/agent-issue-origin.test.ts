import { expect, test } from 'bun:test';
import { issueOriginValues } from './agent-issue-origin.ts';
import { args } from './agent-task.fixture.ts';

test('an Issue carries the message someone asked in, whole or not at all', () => {
    expect(
        issueOriginValues(args({ values: { '--from': '1a2b3c4d', '--target': '#product' } }))
    ).toEqual({ from: '1a2b3c4d', target: '#product' });
    expect(issueOriginValues(args({ values: { '--title': 'Do refunds retry?' } }))).toEqual({});
    for (const [flag, value] of [
        ['--target', '#product'],
        ['--from', '1a2b3c4d'],
    ] as const) {
        expect(() => issueOriginValues(args({ values: { [flag]: value } }))).toThrow(
            '--target and --from go together'
        );
    }
    expect(() =>
        issueOriginValues(args({ values: { '--from': '1a2b3c4d', '--target': 'product' } }))
    ).toThrow('Invalid target "product".');
});
