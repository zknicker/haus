import { Autocomplete, SearchField } from '@heroui/react';
import type * as React from 'react';

export function PickerSearch({
    children,
    label,
    pinned,
}: {
    children: React.ReactNode;
    label: string;
    pinned?: string;
}) {
    return (
        <Autocomplete.Filter
            filter={(textValue, input, node) =>
                node.key === pinned || matchesWords(textValue, input)
            }
        >
            <SearchField aria-label={label} autoFocus name="picker-search" variant="secondary">
                <SearchField.Group>
                    <SearchField.SearchIcon />
                    <SearchField.Input placeholder={label} />
                    <SearchField.ClearButton />
                </SearchField.Group>
            </SearchField>
            {children}
        </Autocomplete.Filter>
    );
}

function matchesWords(textValue: string, input: string) {
    const text = textValue.toLowerCase();
    return input
        .toLowerCase()
        .split(/\s+/u)
        .every((word) => text.includes(word));
}
