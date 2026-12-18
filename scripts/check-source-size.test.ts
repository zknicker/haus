import { describe, expect, test } from 'bun:test';
import {
    countSourceLines,
    evaluateSourceSizes,
    isSourcePath,
    type SourceSizePolicy,
} from './check-source-size';

const policy: SourceSizePolicy = {
    lineLimit: 300,
    namedExceptions: {
        'instructions.ts': { maxLines: 500, reason: 'Instruction corpus.' },
    },
};

describe('source-size policy', () => {
    test('counts physical lines without treating the final newline as a line', () => {
        expect(countSourceLines('')).toBe(0);
        expect(countSourceLines('one')).toBe(1);
        expect(countSourceLines('one\ntwo\n')).toBe(2);
        expect(countSourceLines('one\r\ntwo')).toBe(2);
    });

    test('covers first-party web, native, and tooling source files', () => {
        expect(
            [
                'app.tsx',
                'main.mjs',
                'App.swift',
                'tool.rs',
                'check.py',
                'setup.sh',
                'shader.metal',
                'main.odin',
            ].every(isSourcePath)
        ).toBe(true);
        expect(isSourcePath('generated.json')).toBe(false);
    });

    test('accepts ordinary files and named exceptions', () => {
        expect(
            evaluateSourceSizes(
                [
                    { lines: 300, path: 'ordinary.ts' },
                    { lines: 480, path: 'instructions.ts' },
                ],
                policy
            )
        ).toEqual([]);
    });

    test('rejects new oversized files and growth above either ceiling', () => {
        expect(
            evaluateSourceSizes(
                [
                    { lines: 301, path: 'ordinary.ts' },
                    { lines: 501, path: 'instructions.ts' },
                ],
                policy
            )
        ).toEqual([
            'instructions.ts: 501 lines exceeds named ceiling 500',
            'ordinary.ts: 301 lines exceeds limit 300',
        ]);
    });

    test('rejects stale or unexplained policy entries', () => {
        expect(
            evaluateSourceSizes([{ lines: 350, path: 'shared.ts' }], {
                lineLimit: 300,
                namedExceptions: {
                    'missing.ts': { maxLines: 400, reason: 'Generated.' },
                    'shared.ts': { maxLines: 300, reason: '' },
                },
            })
        ).toEqual([
            'missing.ts: policy entry has no matching source file',
            'shared.ts: 350 lines exceeds named ceiling 300',
            'shared.ts: named ceiling 300 must exceed 300',
            'shared.ts: named exception needs a reason',
        ]);
    });
});
