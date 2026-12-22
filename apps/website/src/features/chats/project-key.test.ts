import { describe, expect, test } from 'bun:test';
import { normalizeProjectKey, projectKeyIssue } from './project-key.ts';

describe('Project key field', () => {
    test('typed keys read as capitals', () => {
        expect(normalizeProjectKey(' sec2 ')).toBe('SEC2');
    });

    test('a key is 2 to 5 capitals or digits starting with a letter', () => {
        expect(projectKeyIssue('')).toBeNull();
        expect(projectKeyIssue('OPS')).toBeNull();
        expect(projectKeyIssue('O')).toBe(
            'A key is 2 to 5 capital letters or digits, starting with a letter, like SEC.'
        );
        expect(projectKeyIssue('2OPS')).not.toBeNull();
        expect(projectKeyIssue('TOOLONG')).not.toBeNull();
    });
});
