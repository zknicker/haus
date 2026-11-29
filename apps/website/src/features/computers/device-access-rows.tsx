import type { ComputerAgentAccessScope } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Switch } from '@heroui/react';
import { useSetAgentAccessScope } from '../../hooks/computer-access/use-agent-access-scope.ts';
import { useSetComputerUseEnabled } from '../../hooks/computer-use/use-computer-use-enabled.ts';
import { withSaveErrorToast } from '../../lib/saving-toast.ts';

export function SharedAccessRow({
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
    const shared = computer.agentAccessScope === 'shared';
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Shared</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    Lets every Captain on this Server run tools on this {deviceKind}, not only those
                    whose Machine it is.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <SettingSwitch
                    isDisabled={
                        !computer.canChangeAgentAccess ||
                        setScope.isPending ||
                        (!shared && !computer.canShareAgentAccess)
                    }
                    isSelected={shared}
                    label="Shared"
                    onChange={(next) => {
                        withSaveErrorToast(() =>
                            setScope.mutateAsync({
                                computerId: computer.id,
                                scope: next ? 'shared' : 'private',
                                serverId,
                            })
                        ).catch(() => undefined);
                    }}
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
                    Lets agents that run tools here see the screen and use apps.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <SettingSwitch
                    isDisabled={
                        !computer.canChangeComputerUse ||
                        setEnabled.isPending ||
                        (!enabled && !computer.canEnableComputerUse)
                    }
                    isSelected={enabled}
                    label="Computer use"
                    onChange={(next) => {
                        withSaveErrorToast(() =>
                            setEnabled.mutateAsync({
                                computerId: computer.id,
                                enabled: next,
                                serverId,
                            })
                        ).catch(() => undefined);
                    }}
                />
            </ItemCard.Action>
        </ItemCard>
    );
}

function SettingSwitch({
    isDisabled,
    isSelected,
    label,
    onChange,
}: {
    isDisabled: boolean;
    isSelected: boolean;
    label: string;
    onChange: (next: boolean) => void;
}) {
    return (
        <Switch
            aria-label={label}
            isDisabled={isDisabled}
            isSelected={isSelected}
            onChange={onChange}
        >
            <Switch.Content>
                <Switch.Control>
                    <Switch.Thumb />
                </Switch.Control>
            </Switch.Content>
        </Switch>
    );
}
