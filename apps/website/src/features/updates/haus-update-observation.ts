import type { HausReleaseDiscovery } from '@haus/api';
import type { useDesktopUpdate } from '../../hooks/desktop/use-desktop-update.ts';
import { isElectronDesktopApp } from '../../lib/desktop-bridge.ts';
import type { ComputerUpdateComputer } from '../computers/computer-update-card.tsx';
import { computerLabel } from '../computers/presentation.ts';
import type { HausUpdateComputer, HausUpdateDesktop } from './haus-update-model.ts';
import { projectHausUpdate } from './haus-update-model.ts';

export type DesktopUpdateObservation = ReturnType<typeof useDesktopUpdate>;

export function projectObservedUpdate(input: {
    computers: readonly ComputerUpdateComputer[];
    desktop: DesktopUpdateObservation;
    discovery: HausReleaseDiscovery;
}) {
    return projectHausUpdate({
        computers: input.computers.map(projectComputer),
        desktop: projectDesktop(input.desktop),
        release: input.discovery.latest,
    });
}

function projectComputer(computer: ComputerUpdateComputer) {
    return {
        currentVersion: computer.productVersion,
        detail: computer.updateDetail,
        failedPhase: computer.updateFailedPhase,
        health: computer.health,
        id: computer.id,
        lastConnectedAt: computer.lastConnectedAt,
        name: computerLabel(computer),
        phase: computer.updatePhase,
        progress:
            computer.updateDownloadedBytes !== null &&
            computer.updateTotalBytes !== null &&
            computer.updateTotalBytes > 0
                ? computer.updateDownloadedBytes / computer.updateTotalBytes
                : null,
        reportedTargetVersion: computer.updateTargetVersion,
        updateUpdatedAt: computer.updateUpdatedAt,
    } satisfies HausUpdateComputer;
}

function projectDesktop(desktop: DesktopUpdateObservation) {
    if (!isElectronDesktopApp()) {
        return { kind: 'web' } satisfies HausUpdateDesktop;
    }
    return {
        currentVersion: desktop.installedVersion,
        detail: desktop.status.phase === 'error' ? desktop.status.message : null,
        kind: 'desktop',
        phase: desktop.status.phase === 'unsupported' ? 'idle' : desktop.status.phase,
        progress: desktop.status.phase === 'downloading' ? desktop.status.progress : null,
    } satisfies HausUpdateDesktop;
}
