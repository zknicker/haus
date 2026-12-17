export interface FilterOption {
    label: string;
    value: string;
}

export interface FilterField {
    id: 'assignee' | 'captain' | 'label' | 'machine' | 'model' | 'priority' | 'project' | 'status';
    label: string;
    options: readonly FilterOption[];
}

export function activeFilters(fields: readonly FilterField[], params: URLSearchParams) {
    return fields.flatMap((field) => {
        const value = params.get(field.id);
        if (value === null) {
            return [];
        }
        const valueLabel = field.options.find((option) => option.value === value)?.label ?? value;
        return [{ field, value, valueLabel }];
    });
}
