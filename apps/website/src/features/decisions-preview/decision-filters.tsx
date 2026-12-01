import { Button, Dropdown, Kbd, Label, Tooltip } from '@heroui/react';
import { FilterHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import type { Decision } from './decisions.fixture.ts';

export function DecisionFilterMenu({
    decisions,
    onChange,
    value,
}: {
    decisions: readonly Decision[];
    onChange: (filter: string) => void;
    value: string;
}) {
    const sources = [
        ...new Set(decisions.map((decision) => (decision.crewTask ? 'Crew' : decision.captain))),
    ];
    const label = value === 'all' ? 'Filter by Captain' : `Showing ${value}`;
    return (
        <Dropdown>
            <Tooltip>
                <Button aria-label={label} isIconOnly size="sm" variant="ghost">
                    <Icon
                        aria-hidden="true"
                        className={value === 'all' ? 'text-muted' : 'text-accent'}
                        icon={FilterHorizontalIcon}
                    />
                </Button>
                <Tooltip.Content>{label}</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    aria-label="Filter by Captain"
                    disallowEmptySelection
                    onSelectionChange={(keys) => {
                        const [key] = keys === 'all' ? ['all'] : [...keys];
                        onChange(String(key ?? 'all'));
                    }}
                    selectedKeys={[value]}
                    selectionMode="single"
                >
                    {['all', ...sources].map((source) => (
                        <Dropdown.Item id={source} key={source} textValue={source}>
                            <Label>{source === 'all' ? 'All Captains' : source}</Label>
                            <span className="text-muted ms-auto text-sm tabular-nums">
                                {
                                    decisions.filter((decision) => matchesFilter(decision, source))
                                        .length
                                }
                            </span>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

export function DecisionKeysLine() {
    return (
        <p className="text-muted flex items-center gap-1 text-xs">
            <Kbd>J</Kbd>
            <Kbd>K</Kbd>
            <span className="me-2">move</span>
            <Kbd>R</Kbd>
            <span className="me-2">reply</span>
            <Kbd>S</Kbd>
            <span>skip</span>
        </p>
    );
}

export function matchesFilter(decision: Decision, filter: string) {
    if (filter === 'all') {
        return true;
    }
    if (filter === 'Crew') {
        return decision.crewTask !== undefined;
    }
    return decision.crewTask === undefined && decision.captain === filter;
}
