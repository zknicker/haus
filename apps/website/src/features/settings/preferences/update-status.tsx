import type { DesktopUpdateStatus } from '../../../hooks/desktop/use-desktop-update.ts';
import { cn } from '../../../lib/utils.ts';

export function UpdateStatusMessage({
    detail,
    tone,
}: {
    detail: string;
    tone: 'error' | 'neutral' | 'success';
}) {
    return (
        <p
            className={cn(
                'mt-1 text-sm font-medium',
                tone === 'success' && 'text-success',
                tone === 'error' && 'text-danger',
                tone === 'neutral' && 'text-muted'
            )}
            role={tone === 'error' ? 'alert' : undefined}
        >
            {detail}
        </p>
    );
}

export function getUpdateStatusMessage(status: DesktopUpdateStatus, hasCheckedForUpdate: boolean) {
    switch (status.phase) {
        case 'current':
            return (
                hasCheckedForUpdate ? { detail: 'Up to date', tone: 'success' } : null
            ) satisfies null | {
                detail: string;
                tone: 'error' | 'neutral' | 'success';
            };
        case 'available':
        case 'ready':
            return {
                detail: `Haus v${status.version} is available.`,
                tone: 'neutral',
            } satisfies null | {
                detail: string;
                tone: 'error' | 'neutral' | 'success';
            };
        case 'error':
            return { detail: status.message, tone: 'error' } satisfies null | {
                detail: string;
                tone: 'error' | 'neutral' | 'success';
            };
        case 'checking':
        case 'unsupported':
            return (
                hasCheckedForUpdate
                    ? {
                          detail:
                              status.phase === 'unsupported'
                                  ? 'App updates are installed through the packaged Mac app.'
                                  : 'Checking for updates…',
                          tone: 'neutral',
                      }
                    : null
            ) satisfies null | {
                detail: string;
                tone: 'error' | 'neutral' | 'success';
            };
        case 'downloading':
        case 'restarting':
        case 'idle':
            return null;
    }
}
