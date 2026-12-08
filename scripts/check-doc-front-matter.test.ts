import { describe, expect, test } from 'bun:test';
import { inspectDocFrontMatter, isRoutedDocPath } from './check-doc-front-matter';

function doc(frontMatter: string) {
    return `---\n${frontMatter}\n---\n\n# Title\n`;
}

describe('doc front matter', () => {
    test('routes the docs folder except archive, research, and hidden paths', () => {
        expect(['docs/README.md', 'docs/api/tasks.md'].every(isRoutedDocPath)).toBe(true);
        expect(
            [
                'specs/tasks.md',
                'docs/archive/old.md',
                'docs/api/research/notes.md',
                'docs/.drafts/x.md',
                'docs/api/tasks.txt',
            ].some(isRoutedDocPath)
        ).toBe(false);
    });

    test('accepts one short sentence and up to three short hints', () => {
        expect(
            inspectDocFrontMatter(
                'docs/ok.md',
                doc(
                    'summary: The Task API, its records, and its refusal codes.\nread_when:\n  - calling or changing a `task.*` procedure\n  - reading a Task record\n  - subscribing to Task events'
                )
            )
        ).toEqual([]);
    });

    test('rejects a missing or unclosed front matter block', () => {
        expect(inspectDocFrontMatter('docs/a.md', '# Title\n')).toEqual([
            'docs/a.md: starts without front matter',
        ]);
        expect(inspectDocFrontMatter('docs/b.md', '---\nsummary: x.\n')).toEqual([
            'docs/b.md: front matter is not closed',
        ]);
    });

    test('rejects summaries that are several sentences, unterminated, or too long', () => {
        expect(
            inspectDocFrontMatter(
                'docs/a.md',
                doc(
                    'summary: Tasks in the App. The Task page and panel.\nread_when:\n  - changing Tasks'
                )
            )
        ).toEqual(['docs/a.md: summary must be one sentence ending in a period']);
        expect(
            inspectDocFrontMatter(
                'docs/b.md',
                doc('summary: Tasks in the App; the Task page\nread_when:\n  - changing Tasks')
            )
        ).toEqual(['docs/b.md: summary must be one sentence ending in a period']);
        expect(
            inspectDocFrontMatter(
                'docs/c.md',
                doc(`summary: ${'a'.repeat(120)}.\nread_when:\n  - changing Tasks`)
            )
        ).toEqual(['docs/c.md: summary is 121 characters, limit 120']);
    });

    test('rejects a missing, quoted, or folded summary', () => {
        expect(inspectDocFrontMatter('docs/a.md', doc('read_when:\n  - changing Tasks'))).toEqual([
            'docs/a.md: summary is missing',
        ]);
        expect(
            inspectDocFrontMatter(
                'docs/b.md',
                doc("summary: 'Tasks in the App.'\nread_when:\n  - changing Tasks")
            )
        ).toEqual(['docs/b.md: summary must be one unquoted line']);
        expect(
            inspectDocFrontMatter(
                'docs/c.md',
                doc('summary: >\n  Tasks in the App.\nread_when:\n  - changing Tasks')
            )
        ).toEqual(['docs/c.md: summary must be one unquoted line']);
    });

    test('rejects empty, too many, or too long read_when hints', () => {
        expect(inspectDocFrontMatter('docs/a.md', doc('summary: Tasks.\nread_when: []'))).toEqual([
            'docs/a.md: read_when needs at least one hint',
        ]);
        expect(
            inspectDocFrontMatter(
                'docs/b.md',
                doc('summary: Tasks.\nread_when:\n  - one\n  - two\n  - three\n  - four')
            )
        ).toEqual(['docs/b.md: read_when has 4 hints, limit 3']);
        const longHint = `changing ${'x'.repeat(72)}`;
        expect(
            inspectDocFrontMatter('docs/c.md', doc(`summary: Tasks.\nread_when:\n  - ${longHint}`))
        ).toEqual([`docs/c.md: read_when hint is 81 characters, limit 80: ${longHint}`]);
        expect(
            inspectDocFrontMatter(
                'docs/d.md',
                doc('summary: Tasks.\nread_when:\n  - changing Files (wire name: artifacts)')
            )
        ).toEqual(['docs/d.md: read_when hint must be non-empty plain text']);
    });
});
