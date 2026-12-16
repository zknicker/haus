import { Button, Dropdown, Label } from '@heroui/react';
import { ArrowDown01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type { Key } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import type { ActivityLogAgent } from '../../members/agent-profile/agent-activity-log-entries.ts';

const agentsParam = 'agents';

export function useActivityAgentFilter(agents: readonly ActivityLogAgent[]) {
    const [searchParams, setSearchParams] = useSearchParams();
    const listed = new Set(agents.map((agent) => agent.id));
    const selected = (searchParams.get(agentsParam) ?? '')
        .split(',')
        .filter((id) => listed.has(id));
    const select = (agentIds: readonly string[]) =>
        setSearchParams(
            (params) => {
                const next = new URLSearchParams(params);
                if (agentIds.length === 0 || agentIds.length === agents.length) {
                    next.delete(agentsParam);
                } else {
                    next.set(agentsParam, agentIds.join(','));
                }
                return next;
            },
            { replace: true }
        );
    return { select, selected };
}

export function ActivityAgentFilter({
    agents,
    onSelectionChange,
    selected,
}: {
    agents: readonly ActivityLogAgent[];
    onSelectionChange: (agentIds: string[]) => void;
    selected: readonly string[];
}) {
    const label =
        selected.length === 0
            ? 'All Captains'
            : selected.length === 1
              ? (agents.find((agent) => agent.id === selected[0])?.displayName ?? '1 Captain')
              : `${selected.length} Captains`;
    return (
        <Dropdown>
            <Button aria-label={`Filter by Captain: ${label}`} size="sm" variant="ghost">
                {label}
                <Icon
                    aria-hidden="true"
                    data-slot="toolbar-indicator"
                    icon={ArrowDown01Icon}
                    size={14}
                />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    aria-label="Captains"
                    onSelectionChange={(keys) =>
                        onSelectionChange(keys === 'all' ? [] : readAgentIds(keys, agents))
                    }
                    selectedKeys={new Set(selected)}
                    selectionMode="multiple"
                >
                    {agents.map((agent) => (
                        <Dropdown.Item id={agent.id} key={agent.id} textValue={agent.displayName}>
                            <EntityAvatar
                                name={agent.displayName}
                                size={16}
                                src={agent.avatarUrl}
                            />
                            <Label>{agent.displayName}</Label>
                            <Dropdown.ItemIndicator />
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

function readAgentIds(keys: Set<Key>, agents: readonly ActivityLogAgent[]) {
    return agents.filter((agent) => keys.has(agent.id)).map((agent) => agent.id);
}
