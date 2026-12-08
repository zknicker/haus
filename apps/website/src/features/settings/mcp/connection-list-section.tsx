import { ItemCard, ItemCardGroup, PressableFeedback } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { ArrowRight01Icon, PlugSocketIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { SettingsEmptyState } from '../layout/settings-empty.tsx';
import { SettingsStatusChip, SettingsStatusTitle } from '../layout/settings-row-title.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { ConnectionGlyph } from './connection-mark.tsx';
import { toConnectionView } from './connection-view.tsx';
import { connectionStatusLabel, type McpConnection } from './mcp-server-shared.ts';

/**
 * What this Server is connected to, one row per account: the brand tile, the
 * name over its account, and status. The rows sit in one card like every
 * other settings list (Servers, Devices, Projects); the catalog of services
 * to add sits behind Explore connections, so the page leads with what is in
 * place.
 */
export function ConnectionListSection({
    onExplore,
    onSelect,
    serverId,
}: {
    onExplore: () => void;
    onSelect: (connectionId: string) => void;
    serverId: string;
}) {
    const connections = useConnections(serverId);
    const items = listedConnections(connections.data ?? []).map((connection) =>
        toConnectionView(connection)
    );
    const status = connectionsStatus({ connections, count: items.length, onExplore });

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>
                    Connected
                    {items.length > 0 ? (
                        // The leading space keeps "Connected 2" two words to
                        // assistive tech; the margin is the visual gap.
                        <span className="text-muted ms-2 tabular-nums">
                            <span className="sr-only"> </span>
                            {items.length}
                        </span>
                    ) : null}
                </ItemCardGroup.Title>
                {items.length > 0 ? (
                    <Button onPress={onExplore} size="sm" variant="secondary">
                        Explore connections
                    </Button>
                ) : null}
            </ItemCardGroup.Header>
            {status ?? (
                <ItemCardGroup>
                    {items.map((connection, index) => (
                        <Fragment key={connection.id}>
                            {index > 0 ? <Separator /> : null}
                            <ItemCard<'button'>
                                className="relative w-full cursor-(--cursor-interactive) overflow-hidden text-left"
                                // The handler rides on ItemCard, not on the rendered button:
                                // `render` spreads the component's own props last.
                                onClick={() => onSelect(connection.id)}
                                render={(props) => <button type="button" {...props} />}
                            >
                                <PressableFeedback.Highlight />
                                <ItemCard.Icon>
                                    <ConnectionGlyph connection={connection} />
                                </ItemCard.Icon>
                                <ItemCard.Content>
                                    <SettingsStatusTitle
                                        status={
                                            connection.connected ? null : (
                                                <SettingsStatusChip>
                                                    {connectionStatusLabel(connection)}
                                                </SettingsStatusChip>
                                            )
                                        }
                                    >
                                        {connection.name}
                                    </SettingsStatusTitle>
                                    <ItemCard.Description className="max-w-full">
                                        {connectionAccountLabel(connection)}
                                    </ItemCard.Description>
                                </ItemCard.Content>
                                <ItemCard.Action>
                                    <Icon
                                        aria-hidden="true"
                                        className="text-muted"
                                        icon={ArrowRight01Icon}
                                        size={16}
                                    />
                                </ItemCard.Action>
                            </ItemCard>
                        </Fragment>
                    ))}
                </ItemCardGroup>
            )}
        </ItemCardGroup>
    );
}

function connectionsStatus({
    connections,
    count,
    onExplore,
}: {
    connections: ReturnType<typeof useConnections>;
    count: number;
    onExplore: () => void;
}) {
    if (connections.isPending && !connections.data) {
        return (
            <div aria-busy="true" className="min-h-32">
                <span className="sr-only">Loading connections</span>
            </div>
        );
    }
    if (connections.error && !connections.data) {
        return <SettingsRowError>{connections.error.message}</SettingsRowError>;
    }
    if (count === 0) {
        return (
            <SettingsEmptyState
                action={<Button onPress={onExplore}>Explore connections</Button>}
                description="Captains use connections to reach your tools and accounts."
                icon={PlugSocketIcon}
                title="Connect a service"
            />
        );
    }
    return null;
}

export function listedConnections<Connection extends { preset: string | null }>(
    connections: readonly Connection[]
) {
    return connections.filter((connection) => connection.preset !== 'github');
}

export function connectionAccountLabel(
    connection: Pick<McpConnection, 'accountLabel' | 'builtIn' | 'name'>
) {
    if (connection.accountLabel && !echoesName(connection.accountLabel, connection.name)) {
        return connection.accountLabel;
    }
    return connection.builtIn ? 'Built in' : 'Custom';
}

function echoesName(label: string, name: string) {
    return comparable(name).includes(comparable(label));
}

function comparable(text: string) {
    return text.toLowerCase().replace(/[^a-z0-9]/gu, '');
}
