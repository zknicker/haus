import { Dropdown, Label, Separator } from '@heroui/react';
import {
    AiBrain01Icon,
    Cancel01Icon,
    ComputerIcon,
    FilterIcon,
    Folder01Icon,
    LabelIcon,
    Progress02Icon,
    UserIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useSetSearchParam } from '../issues/issue-filter-select.tsx';
import { IssuePriorityIcon } from '../issues/issue-glyphs.tsx';
import { activeFilters, type FilterField } from './filter-chips.ts';
import { HeaderMenuButton } from './header-menu-button.tsx';

const fieldIcons = {
    assignee: UserIcon,
    captain: UserIcon,
    label: LabelIcon,
    machine: ComputerIcon,
    model: AiBrain01Icon,
    project: Folder01Icon,
    status: Progress02Icon,
};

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
                            {field.id === 'priority' ? (
                                <IssuePriorityIcon className="size-[16px]" priority="high" />
                            ) : (
                                <Icon icon={fieldIcons[field.id]} size={16} />
                            )}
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
                    <>
                        {offered.length > 0 ? <Separator /> : null}
                        <Dropdown.Item id="clear" textValue="Clear filters">
                            <Icon icon={Cancel01Icon} size={16} />
                            <Label>Clear filters</Label>
                        </Dropdown.Item>
                    </>
                ) : null}
            </Dropdown.Menu>
        </HeaderMenuButton>
    );
}
