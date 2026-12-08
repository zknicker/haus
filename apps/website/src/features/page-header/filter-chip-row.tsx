import { Tag, TagGroup } from '@heroui/react';
import { useSearchParams } from 'react-router-dom';
import { useSetSearchParam } from '../issues/issue-filter-select.tsx';
import { activeFilters, type FilterField } from './filter-chips.ts';

export function FilterChipRow({
    fields,
    label,
}: {
    fields: readonly FilterField[];
    label: string;
}) {
    const [params] = useSearchParams();
    const setParam = useSetSearchParam();
    const active = activeFilters(fields, params);
    if (active.length === 0) {
        return null;
    }
    return (
        <div className="filter-chip-row">
            <TagGroup
                aria-label={`${label} filters`}
                onRemove={(keys) => {
                    for (const key of keys) {
                        setParam(String(key), null);
                    }
                }}
                size="sm"
            >
                <TagGroup.List>
                    {active.map(({ field, valueLabel }) => (
                        <Tag
                            id={field.id}
                            key={field.id}
                            textValue={`${field.label} is ${valueLabel}`}
                        >
                            <span className="text-muted">{field.label} is</span>
                            {valueLabel}
                        </Tag>
                    ))}
                </TagGroup.List>
            </TagGroup>
        </div>
    );
}
