import { describe, expect, test } from 'bun:test';
import { activeFilters } from './filter-chips.ts';

const fields = [
    { id: 'project', label: 'Project', options: [{ label: 'Docs', value: 'cht_docs' }] },
    { id: 'status', label: 'Status', options: [{ label: 'In progress', value: 'started' }] },
    { id: 'label', label: 'Label', options: [] },
] as const;

describe('filter chips', () => {
    test('active filters come from the URL, in field order, with their value labels', () => {
        const params = new URLSearchParams('status=started&project=cht_docs&view=all');
        expect(
            activeFilters(fields, params).map(({ field, value, valueLabel }) => [
                field.id,
                value,
                valueLabel,
            ])
        ).toEqual([
            ['project', 'cht_docs', 'Docs'],
            ['status', 'started', 'In progress'],
        ]);
    });

    test('an unknown value still shows, as itself', () => {
        const params = new URLSearchParams('project=cht_gone');
        expect(activeFilters(fields, params)[0]?.valueLabel).toBe('cht_gone');
    });
});
