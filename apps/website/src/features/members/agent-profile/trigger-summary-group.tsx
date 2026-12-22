import type { Trigger } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator, Switch } from '@heroui/react';
import { useTriggerSetStatus } from '../../../hooks/members/use-trigger-set-status.ts';
import { formatTriggerActivity, triggerCreatorName } from './agent-trigger-model.ts';
import { AutomationFactRow } from './automation-fact-row.tsx';

export function TriggerSummaryGroup({
    ownerName,
    serverId,
    trigger,
}: {
    ownerName: string;
    serverId: string;
    trigger: Trigger;
}) {
    const { setStatus } = useTriggerSetStatus(serverId);
    const isArmed = trigger.status === 'armed';

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Trigger</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Active</ItemCard.Title>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <Switch
                            aria-label="Active"
                            isSelected={isArmed}
                            onChange={(selected) =>
                                setStatus(trigger.id, selected ? 'armed' : 'disabled')
                            }
                        >
                            <Switch.Content>
                                <Switch.Control>
                                    <Switch.Thumb />
                                </Switch.Control>
                            </Switch.Content>
                        </Switch>
                    </ItemCard.Action>
                </ItemCard>
                <Separator />
                <AutomationFactRow title="Created by">
                    {triggerCreatorName(trigger, ownerName)}
                </AutomationFactRow>
                <Separator />
                <AutomationFactRow title="Activity">
                    {formatTriggerActivity(trigger)}
                </AutomationFactRow>
            </ItemCardGroup>
        </ItemCardGroup>
    );
}
