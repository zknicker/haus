import { ItemCard, ItemCardGroup, PressableFeedback } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment } from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useOpenCaptain } from '../../hooks/agents/use-open-captain.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import type { HausOutputs } from '../../lib/haus-server.tsx';
import { resolveRuntimeConfig } from '../members/agent-profile/runtime-model.ts';
import { SettingsEmptyRow } from '../settings/layout/settings-empty.tsx';
import { SettingsStatusChip, SettingsStatusTitle } from '../settings/layout/settings-row-title.tsx';
import { SettingsFact } from '../settings/layout/settings-text.tsx';
import { availabilityLabel } from './presentation.ts';

type Agent = HausOutputs['agent']['list'][number];

export interface HomeCaptainRow {
    availability: Agent['availability'];
    avatarUrl: string | null;
    displayName: string;
    id: string;
    model: string;
    wakePause: Agent['wakePause'];
}

export function ComputerAgents({ computerId, serverId }: { computerId: string; serverId: string }) {
    const openAgentProfile = useOpenCaptain();
    const agents = useAgents(serverId);
    const computers = useComputers(serverId);
    const connections = useModelConnections(serverId);
    const computer = computers.data?.find((candidate) => candidate.id === computerId);

    if (!computer || agents.isPending || connections.isPending) {
        return null;
    }

    return (
        <section>
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Default Captains</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                {agents.data ? (
                    <HomeCaptainList
                        onOpenAgent={openAgentProfile}
                        rows={agents.data
                            .filter((agent) => agent.computerId === computerId)
                            .map((agent) =>
                                homeCaptainRow(agent, connections.data?.runnerModels ?? [])
                            )}
                    />
                ) : agents.isError ? (
                    <ItemCardGroup>
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Title>Couldn’t load Captains</ItemCard.Title>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <Button
                                    onPress={() => void agents.refetch()}
                                    size="sm"
                                    variant="secondary"
                                >
                                    Retry
                                </Button>
                            </ItemCard.Action>
                        </ItemCard>
                    </ItemCardGroup>
                ) : null}
            </ItemCardGroup>
        </section>
    );
}

export function HomeCaptainList({
    onOpenAgent,
    rows,
}: {
    onOpenAgent: (agentId: string) => void;
    rows: readonly HomeCaptainRow[];
}) {
    return (
        <ItemCardGroup>
            {rows.length === 0 ? (
                <SettingsEmptyRow>No Captains use this device by default</SettingsEmptyRow>
            ) : (
                rows.map((row, index) => (
                    <Fragment key={row.id}>
                        {index > 0 ? <Separator /> : null}
                        <ItemCard<'button'>
                            className="relative w-full cursor-(--cursor-interactive) overflow-hidden text-left"
                            onClick={() => onOpenAgent(row.id)}
                            render={(props) => <button type="button" {...props} />}
                        >
                            <PressableFeedback.Highlight />
                            <EntityAvatar name={row.displayName} size="sm" src={row.avatarUrl} />
                            <ItemCard.Content>
                                <SettingsStatusTitle
                                    status={
                                        isQuiet(row) ? null : (
                                            <SettingsStatusChip color={attentionColor(row)}>
                                                {availabilityLabel(row)}
                                            </SettingsStatusChip>
                                        )
                                    }
                                >
                                    {row.displayName}
                                </SettingsStatusTitle>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <div className="flex items-center gap-2">
                                    <SettingsFact>{row.model}</SettingsFact>
                                    <Icon
                                        aria-hidden="true"
                                        className="text-muted"
                                        icon={ArrowRight01Icon}
                                        size={16}
                                    />
                                </div>
                            </ItemCard.Action>
                        </ItemCard>
                    </Fragment>
                ))
            )}
        </ItemCardGroup>
    );
}

function isQuiet(row: HomeCaptainRow) {
    return !row.wakePause && (row.availability === 'idle' || row.availability === 'working');
}

function attentionColor(row: HomeCaptainRow) {
    return row.wakePause || row.availability === 'error' ? 'warning' : 'default';
}

function homeCaptainRow(agent: Agent, catalog: Parameters<typeof resolveRuntimeConfig>[1]) {
    return {
        availability: agent.availability,
        avatarUrl: agent.avatarUrl,
        displayName: agent.displayName,
        id: agent.id,
        model: resolveRuntimeConfig(agent, catalog).modelLabel,
        wakePause: agent.wakePause,
    } satisfies HomeCaptainRow;
}
