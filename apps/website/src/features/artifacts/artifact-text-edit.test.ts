import { expect, test } from 'bun:test';
import { artifactPublishResultSchema, artifactRevisionConflictSchema } from '@haus/api';
import {
    artifactTextEditable,
    artifactTextEditorGate,
    artifactTextSaveInput,
    artifactTextSaveOutcome,
} from './artifact-text-edit.ts';

const sent = 'a'.repeat(64);

const { artifact: head } = artifactPublishResultSchema.parse({
    artifact: {
        artifact_id: 'art_1',
        content_type: 'text/markdown',
        created_at: '2026-11-19T10:00:00.000Z',
        creator: { type: 'user', user_id: 'usr_1' },
        filename: 'SKILL.md',
        path: 'agents/blippy/skills/triage/SKILL.md',
        revision_id: 'rev_3',
        revision_number: 3,
        sha256: sent,
        size_bytes: 12,
        stable_url: 'https://haus.test/f/art_1',
        title: 'SKILL.md',
        updated_at: '2026-11-19T10:05:00.000Z',
        version_url: 'https://haus.test/f/art_1/rev_3',
    },
});

test('only the current revision of a text file within the read limit is editable', () => {
    const markdown = { content_type: 'text/markdown', filename: 'AGENTS.md', size_bytes: 2048 };
    const live = { pinned: false };

    expect(artifactTextEditable(markdown, live)).toBe(true);
    expect(
        artifactTextEditable(
            { content_type: 'text/plain', filename: 'notes.txt', size_bytes: 10 },
            live
        )
    ).toBe(true);
    expect(artifactTextEditable(markdown, { pinned: true })).toBe(false);
    expect(
        artifactTextEditable(
            { content_type: 'image/png', filename: 'logo.png', size_bytes: 2048 },
            live
        )
    ).toBe(false);
    expect(artifactTextEditable({ ...markdown, size_bytes: 1_048_577 }, live)).toBe(false);
});

test('a save carries the edited revision as its base, the path, and a bare content type', () => {
    expect(
        artifactTextSaveInput(
            { content_type: 'Text/Markdown; charset=utf-8', path: 'agents/blippy/AGENTS.md' },
            'rev_2',
            '# Rules\n'
        )
    ).toEqual({
        base_revision_id: 'rev_2',
        content_type: 'text/markdown',
        path: 'agents/blippy/AGENTS.md',
        text: '# Rules\n',
    });
});

test('a save lands clean, merged onto a newer head, or refused naming the current head', () => {
    const conflict = artifactRevisionConflictSchema.parse({
        code: 'REVISION_CONFLICT',
        current: head,
        message: 'The file moved on.',
    });

    expect(artifactTextSaveOutcome({ artifact: head }, sent)).toEqual({
        artifact: head,
        kind: 'saved',
    });
    expect(artifactTextSaveOutcome({ artifact: head }, 'b'.repeat(64))).toEqual({
        artifact: head,
        kind: 'merged',
    });
    expect(artifactTextSaveOutcome({ conflict }, sent)).toEqual({
        current: head,
        kind: 'refused',
        message: 'The file moved on.',
    });
});

test('the editor locks while a save is pending and saves only once something changed', () => {
    expect(
        [
            { changed: true, pending: true },
            { changed: true, pending: false },
            { changed: false, pending: false },
        ].map(artifactTextEditorGate)
    ).toEqual([
        { canSave: false, readOnly: true },
        { canSave: true, readOnly: false },
        { canSave: false, readOnly: false },
    ]);
});
