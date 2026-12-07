import { Dropdown, Label } from '@heroui/react';
import { Cancel01Icon, FilterIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useSetSearchParam } from '../issues/issue-filter-select.tsx';
import { activeFilters, type FilterField } from './filter-chips.ts';
import { HeaderMenuButton } from './header-menu-button.tsx';

export function HeaderFilterMenu({ fields }: { fields: readonly FilterField[] }) {
    const [params] = useSearchParams();
    const setParam = useSetSearchParam();
    const active = activeFilters(fields, params);
    const offered = fields.filter((field) => field.options.length > 0);
    if (offered.length === 0 && active.length === 0) {
        return null;
    }
    return (
        <HeaderMenuButton count={active.length} icon={FilterIcon} label="Filter">
            <Dropdown.Menu
                aria-label="Filter"
                onAction={(key) => {
                    if (key === 'clear') {
                        for (const { field } of active) {
                            setParam(field.id, null);
                        }
                    }
                }}
            >
                {offered.map((field) => (
                    <Dropdown.SubmenuTrigger key={field.id}>
                        <Dropdown.Item id={field.id} textValue={field.label}>
                            <Label>{field.label}</Label>
                            <Dropdown.SubmenuIndicator />
                        </Dropdown.Item>
                        <Dropdown.Popover>
                            <Dropdown.Menu
                                aria-label={field.label}
                                onSelectionChange={(keys) => {
                                    const [value] = keys === 'all' ? [] : [...keys];
                                    setParam(field.id, value === undefined ? null : String(value));
                                }}
                                selectedKeys={new Set(params.getAll(field.id))}
                                selectionMode="single"
                            >
                                {field.options.map((option) => (
                                    <Dropdown.Item
                                        id={option.value}
                                        key={option.value}
                                        textValue={option.label}
                                    >
                                        <Label>{option.label}</Label>
                                        <Dropdown.ItemIndicator />
                                    </Dropdown.Item>
                                ))}
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown.SubmenuTrigger>
                ))}
                {active.length > 0 ? (
                    <Dropdown.Item id="clear" textValue="Clear filters">
                        <Icon aria-hidden="true" icon={Cancel01Icon} size={16} />
                        <Label>Clear filters</Label>
                    </Dropdown.Item>
                ) : null}
            </Dropdown.Menu>
        </HeaderMenuButton>
    );
}
