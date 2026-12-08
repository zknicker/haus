import { expect, test } from 'bun:test';
import { isMergedRevision, revisionCompareBase } from './artifact-revision-base.ts';

test('a revision compares against the head it was committed on, else the next older one', () => {
    const versions = [
        { parent_revision_id: 'rev_3', revision_id: 'rev_4' },
        { parent_revision_id: null, revision_id: 'rev_3' },
        { parent_revision_id: 'rev_1', revision_id: 'rev_2' },
        { parent_revision_id: null, revision_id: 'rev_1' },
    ];

    expect(
        ['rev_4', 'rev_3', 'rev_2', 'rev_1', 'rev_9'].map((id) => revisionCompareBase(versions, id))
    ).toEqual(['rev_3', 'rev_2', 'rev_1', null, null]);
});

test('a revision is merged when it was written from an older head than it landed on', () => {
    expect(isMergedRevision({ base_revision_id: 'rev_2', parent_revision_id: 'rev_3' })).toBe(true);
    expect(isMergedRevision({ base_revision_id: 'rev_3', parent_revision_id: 'rev_3' })).toBe(
        false
    );
    expect(isMergedRevision({ base_revision_id: null, parent_revision_id: 'rev_3' })).toBe(false);
});
