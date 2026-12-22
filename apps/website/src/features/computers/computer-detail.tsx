import { Chip } from '@heroui/react';
import { Icon } from '../../components/ui/icon.tsx';
import { ProfileFact } from '../../components/ui/profile-facts.tsx';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { RecordHeader, RecordMark } from '../settings/layout/record-header.tsx';
import { SettingsPageColumn } from '../settings/layout/settings-page-column.tsx';
import { ComputerAccessSection } from './computer-access-section.tsx';
import { ComputerUpdates } from './computer-actions.tsx';
import { ComputerAgents } from './computer-agents.tsx';
import { ComputerDiagnostics } from './computer-diagnostics.tsx';
import { ComputerDiskChip, ComputerDiskWarning } from './computer-disk-warning.tsx';
import { ComputerReposSection } from './computer-repos-section.tsx';
import { ComputerRuntimeIssues } from './computer-runtime-issues.tsx';
import { ComputerToolsSection } from './computer-tools-section.tsx';
import type { ComputerUpdatePreviewState } from './computer-update-preview.tsx';
import { deviceMark } from './device-list-model.ts';
import {
    computerHealthColor,
    computerHealthLabel,
    computerLabel,
    computerPlatformIcon,
    computerSystemLabel,
} from './presentation.ts';

export function ComputerDetail({
    computerId,
    onUpdatePreviewChange,
    serverId,
    serverSlug,
    updatePreview,
}: {
    computerId: string;
    onUpdatePreviewChange: (state: ComputerUpdatePreviewState) => void;
    serverId: string;
    serverSlug: string;
    updatePreview: ComputerUpdatePreviewState;
}) {
    const computers = useComputers(serverId);
    const computer = computers.data?.find((candidate) => candidate.id === computerId);

    if (!computer) {
        return null;
    }

    return (
        <SettingsPageColumn>
            <RecordHeader
                facts={
                    <>
                        {computer.productVersion ? (
                            <ProfileFact
                                className="tabular-nums"
                                label="Version"
                                value={`v${computer.productVersion}`}
                            />
                        ) : null}
                        <ProfileFact
                            className="tabular-nums"
                            label={computer.health !== 'offline' ? 'Connected' : 'Last connected'}
                            value={
                                computer.lastConnectedAt
                                    ? formatTimestamp(computer.lastConnectedAt)
                                    : 'Never'
                            }
                        />
                        <ProfileFact
                            className="tabular-nums"
                            label="Added"
                            value={formatDate(computer.createdAt)}
                        />
                    </>
                }
                icon={
                    <RecordMark>
                        <Icon icon={deviceMark(computer)} />
                    </RecordMark>
                }
                meta={
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Chip color={computerHealthColor(computer.health)} size="sm" variant="soft">
                            <Chip.Label>{computerHealthLabel(computer.health)}</Chip.Label>
                        </Chip>
                        <ComputerDiskChip computerId={computerId} serverId={serverId} />
                        <Chip size="sm" variant="soft">
                            <Icon icon={computerPlatformIcon(computer)} size={12} />
                            <Chip.Label className="min-w-0 truncate">
                                <span className="sr-only">System </span>
                                {computerSystemLabel(computer)}
                            </Chip.Label>
                        </Chip>
                    </div>
                }
                title={computerLabel(computer)}
            />

            <ComputerDiskWarning computerId={computerId} serverId={serverId} />
            <ComputerRuntimeIssues computerId={computerId} serverId={serverId} />
            <ComputerUpdates
                computerId={computerId}
                previewState={updatePreview}
                serverId={serverId}
            />

            <ComputerAccessSection key={computerId} computerId={computerId} serverId={serverId} />
            <ComputerToolsSection computerId={computerId} serverId={serverId} />
            <ComputerReposSection computerId={computerId} serverId={serverId} />
            <ComputerAgents computerId={computerId} serverId={serverId} />
            <ComputerDiagnostics
                computerId={computerId}
                key={computerId}
                onUpdatePreviewChange={onUpdatePreviewChange}
                serverId={serverId}
                serverSlug={serverSlug}
                updatePreview={updatePreview}
            />
        </SettingsPageColumn>
    );
}

function formatTimestamp(value: Date | string) {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

function formatDate(value: Date | string) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}
