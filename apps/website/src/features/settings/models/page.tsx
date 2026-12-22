import { DataGrid, type DataGridColumn, ItemCardGroup } from '@heroui-pro/react';
import { Alert, Chip, SearchField } from '@heroui/react';
import * as React from 'react';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { useImageGenerationSettings } from '../../../hooks/servers/use-image-generation-settings.ts';
import { useModelConnections } from '../../../hooks/servers/use-model-connections.ts';
import { useReadsLanded } from '../../../lib/use-reads-landed.ts';
import { ImageGenerationSettings } from '../image-generation/image-generation-group.tsx';
import { SettingsEmptyState } from '../layout/settings-empty.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { ModelConnectionsGroup } from './connections/model-connections-group.tsx';
import { buildModelCatalog, type ModelCatalogItem, type ModelsComputer } from './model-catalog.ts';

export function ModelsSettings({
    isOwner = false,
    serverId,
}: {
    isOwner?: boolean;
    serverId: string;
}) {
    const computers = useComputers(serverId);
    const landed = useReadsLanded(
        computers,
        useModelConnections(serverId),
        useImageGenerationSettings(serverId, { enabled: isOwner })
    );
    const [query, setQuery] = React.useState('');
    const items: ModelsComputer[] = computers.data ?? [];
    const normalizedQuery = query.trim().toLowerCase();
    const models = buildModelCatalog(items).filter(
        (model) =>
            !normalizedQuery ||
            model.label.toLowerCase().includes(normalizedQuery) ||
            model.id.toLowerCase().includes(normalizedQuery)
    );

    if (!landed) {
        return (
            <SettingsPageColumn>
                <SettingsPageHeader title="Models" />
                <PendingRows label="Loading reported models" />
            </SettingsPageColumn>
        );
    }
    if (computers.error && !computers.data) {
        return (
            <SettingsPageColumn>
                <SettingsPageHeader title="Models" />
                <ModelConnectionsGroup isOwner={isOwner} serverId={serverId} />
                <Alert role="alert" status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                        <Alert.Title>Device inventory unavailable</Alert.Title>
                        <Alert.Description>{computers.error.message}</Alert.Description>
                    </Alert.Content>
                </Alert>
            </SettingsPageColumn>
        );
    }

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Models" />

            <ModelConnectionsGroup isOwner={isOwner} serverId={serverId} />

            <ImageGenerationSettings isOwner={isOwner} serverId={serverId} />

            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>
                        Reported models
                        {computers.data ? (
                            <span className="text-muted ms-2 tabular-nums">
                                <span className="sr-only"> </span>
                                {models.length}
                            </span>
                        ) : null}
                    </ItemCardGroup.Title>
                    <SearchField
                        aria-label="Search models"
                        className="settings-control--wide"
                        onChange={setQuery}
                        value={query}
                    >
                        <SearchField.Group>
                            <SearchField.SearchIcon />
                            <SearchField.Input placeholder="Search models..." />
                            <SearchField.ClearButton />
                        </SearchField.Group>
                    </SearchField>
                </ItemCardGroup.Header>
                {!computers.data && computers.isPending ? (
                    <PendingRows label="Loading reported models" />
                ) : models.length > 0 ? (
                    <DataGrid
                        aria-label="Reported models"
                        columns={modelColumns}
                        data={models}
                        getRowId={(item) => item.id}
                    />
                ) : (
                    <SettingsEmptyState
                        role="status"
                        title={query ? 'No models match your search' : 'No models reported yet'}
                    />
                )}
            </ItemCardGroup>
        </SettingsPageColumn>
    );
}

function PendingRows({ label }: { label: string }) {
    return (
        <div aria-busy="true" className="min-h-24">
            <span className="sr-only">{label}</span>
        </div>
    );
}

const modelColumns: DataGridColumn<ModelCatalogItem>[] = [
    {
        accessorKey: 'label',
        allowsSorting: true,
        cellClassName: 'whitespace-nowrap',
        header: 'Model',
        id: 'label',
        isRowHeader: true,
        minWidth: 180,
        sortFn: (a, b) => a.label.localeCompare(b.label),
    },
    {
        allowsSorting: true,
        cell: (item) => <span className="text-muted font-mono whitespace-nowrap">{item.id}</span>,
        header: 'Identifier',
        id: 'id',
        minWidth: 180,
        sortFn: (a, b) => a.id.localeCompare(b.id),
    },
    {
        cell: (item) => (
            <div className="flex flex-wrap gap-1.5">
                {item.features.map((feature) => (
                    <Chip key={feature} size="sm" variant="soft">
                        {feature}
                    </Chip>
                ))}
            </div>
        ),
        header: 'Features',
        id: 'features',
        minWidth: 180,
    },
    {
        accessorKey: 'computerCount',
        align: 'end',
        allowsSorting: true,
        cellClassName: 'text-muted tabular-nums',
        header: 'Devices',
        id: 'computerCount',
        minWidth: 110,
    },
];
