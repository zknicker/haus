import type { ComputerAgentAccessScope } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Label, ListBox, Select } from '@heroui/react';
import type { Key } from '@heroui/react';
import { useSetAgentAccessScope } from '../../hooks/computer-access/use-agent-access-scope.ts';
import { useSetComputerUseEnabled } from '../../hooks/computer-use/use-computer-use-enabled.ts';
import { withSaveErrorToast } from '../../lib/saving-toast.ts';

const scopeOptions = [
    { id: 'private', label: 'Private' },
    { id: 'shared', label: 'Shared' },
] as const;

const computerUseOptions = [
    { id: 'allow', label: 'Allow' },
    { id: 'deny', label: 'Don’t allow' },
] as const;

export function AccessScopeRow({
    computer,
    deviceKind,
    serverId,
}: {
    computer: {
        agentAccessScope: ComputerAgentAccessScope;
        canChangeAgentAccess: boolean;
        canShareAgentAccess: boolean;
        id: string;
    };
    deviceKind: string;
    serverId: string;
}) {
    const setScope = useSetAgentAccessScope(serverId);
    const scope = computer.agentAccessScope;
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Access</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    {scope === 'shared'
                        ? `Every Captain on this Server can run tools on this ${deviceKind}.`
                        : `Only Captains and Tasks whose Machine is this ${deviceKind} run tools on it.`}
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <SettingSelect
                    disabledKeys={computer.canShareAgentAccess ? [] : ['shared']}
                    isDisabled={
                        !computer.canChangeAgentAccess ||
                        setScope.isPending ||
                        (scope === 'private' && !computer.canShareAgentAccess)
                    }
                    label="Access"
                    onChange={(key) => {
                        withSaveErrorToast(() =>
                            setScope.mutateAsync({
                                computerId: computer.id,
                                scope: key === 'shared' ? 'shared' : 'private',
                                serverId,
                            })
                        ).catch(() => undefined);
                    }}
                    options={scopeOptions}
                    value={scope}
                />
            </ItemCard.Action>
        </ItemCard>
    );
}

export function ComputerUseRow({
    computer,
    serverId,
}: {
    computer: {
        canChangeComputerUse: boolean;
        canEnableComputerUse: boolean;
        computerUseEnabled: boolean;
        id: string;
    };
    serverId: string;
}) {
    const setEnabled = useSetComputerUseEnabled(serverId);
    const enabled = computer.computerUseEnabled;
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Computer use</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    {enabled
                        ? 'Agents that run tools here can see the screen and use apps.'
                        : 'No agent can see the screen or use apps here.'}
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <SettingSelect
                    disabledKeys={computer.canEnableComputerUse ? [] : ['allow']}
                    isDisabled={
                        !computer.canChangeComputerUse ||
                        setEnabled.isPending ||
                        (!enabled && !computer.canEnableComputerUse)
                    }
                    label="Computer use"
                    onChange={(key) => {
                        withSaveErrorToast(() =>
                            setEnabled.mutateAsync({
                                computerId: computer.id,
                                enabled: key === 'allow',
                                serverId,
                            })
                        ).catch(() => undefined);
                    }}
                    options={computerUseOptions}
                    value={enabled ? 'allow' : 'deny'}
                />
            </ItemCard.Action>
        </ItemCard>
    );
}

function SettingSelect({
    disabledKeys,
    isDisabled,
    label,
    onChange,
    options,
    value,
}: {
    disabledKeys: readonly string[];
    isDisabled: boolean;
    label: string;
    onChange: (key: string) => void;
    options: ReadonlyArray<{ id: string; label: string }>;
    value: string;
}) {
    return (
        <Select
            aria-label={label}
            disabledKeys={disabledKeys}
            isDisabled={isDisabled}
            onChange={(key: Key | null) => {
                if (key !== null && String(key) !== value) {
                    onChange(String(key));
                }
            }}
            value={value}
            variant="secondary"
        >
            <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
            </Select.Trigger>
            <Select.Popover placement="bottom end">
                <ListBox>
                    {options.map((option) => (
                        <ListBox.Item id={option.id} key={option.id} textValue={option.label}>
                            <Label>{option.label}</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </Select.Popover>
        </Select>
    );
}
