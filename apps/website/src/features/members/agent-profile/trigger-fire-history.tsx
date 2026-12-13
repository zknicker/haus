import type { TriggerFire } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { Fragment } from 'react';
import { useViewerTimeZone } from '../../../hooks/members/use-viewer-time-zone.ts';
import { SettingsFact } from '../../settings/layout/settings-text.tsx';
import { formatTriggerFireDetail, formatTriggerFireTime } from './agent-trigger-model.ts';

export function TriggerFireHistory({
    fires,
    isPending,
    serverId,
}: {
    fires: TriggerFire[] | undefined;
    isPending: boolean;
    serverId: string;
}) {
    const viewerZone = useViewerTimeZone(serverId);
    const settled = isPending ? undefined : fires;

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Fire history</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            {settled ? (
                <ItemCardGroup className="max-h-64 overflow-y-auto">
                    {settled.length === 0 ? (
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Description>
                                    Nothing has fired this trigger yet.
                                </ItemCard.Description>
                            </ItemCard.Content>
                        </ItemCard>
                    ) : (
                        settled.map((fire, index) => (
                            <Fragment key={fire.id}>
                                {index > 0 ? <Separator /> : null}
                                <ItemCard>
                                    <ItemCard.Content>
                                        <ItemCard.Title className="tabular-nums">
                                            {formatTriggerFireTime(fire, viewerZone)}
                                        </ItemCard.Title>
                                    </ItemCard.Content>
                                    <ItemCard.Action className="min-w-0 shrink">
                                        <SettingsFact className="block truncate text-right tabular-nums">
                                            {formatTriggerFireDetail(fire)}
                                        </SettingsFact>
                                    </ItemCard.Action>
                                </ItemCard>
                            </Fragment>
                        ))
                    )}
                </ItemCardGroup>
            ) : null}
        </ItemCardGroup>
    );
}
