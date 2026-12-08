import type { DesktopUpdateStatus } from '../../../hooks/desktop/use-desktop-update.ts';

export function getUpdateStatusMessage(
    status: DesktopUpdateStatus,
    hasCheckedForUpdate: boolean
): null | {
    detail: string;
    tone: 'error' | 'neutral' | 'success';
} {
    switch (status.phase) {
        case 'current':
            return hasCheckedForUpdate ? { detail: 'Up to date', tone: 'success' } : null;
        case 'available':
        case 'ready':
            return {
                detail: `Haus v${status.version} is available.`,
                tone: 'neutral',
            };
        case 'error':
            return { detail: status.message, tone: 'error' };
        case 'checking':
        case 'unsupported':
            return hasCheckedForUpdate
                ? {
                      detail:
                          status.phase === 'unsupported'
                              ? 'App updates are installed through the packaged Mac app.'
                              : 'Checking for updates…',
                      tone: 'neutral',
                  }
                : null;
        case 'downloading':
        case 'restarting':
        case 'idle':
            return null;
    }
}
