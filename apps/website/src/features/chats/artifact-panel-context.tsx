import { toast } from '@heroui/react';
import * as React from 'react';
import { useDesktopPageOpeners } from '../../hooks/desktop-panes/use-desktop-page-openers.ts';
import type { ArtifactPageTarget } from '../../routes/app/desktop-page-paths.ts';
import { bindWorkspaceTargetToAgent, type HausResourceTarget } from './haus-resource-link.ts';

type ArtifactOpen = (target: HausResourceTarget, title?: string) => void;

const ArtifactPanelContext = React.createContext<ArtifactOpen | null>(null);

export function ArtifactPanelOpenProvider({
    agentId,
    children,
    onOpen,
}: {
    agentId?: string;
    children: React.ReactNode;
    onOpen: (target: HausResourceTarget) => void;
}) {
    const openArtifactPage = useDesktopPageOpeners()?.openArtifact;
    const open = React.useCallback<ArtifactOpen>(
        (target, title) => {
            const bound = bindWorkspaceTargetToAgent(target, agentId);
            routeArtifactOpen(bound, title, { onOpen, openArtifactPage });
        },
        [agentId, onOpen, openArtifactPage]
    );
    return <ArtifactPanelContext.Provider value={open}>{children}</ArtifactPanelContext.Provider>;
}

export function useArtifactPanelOpen() {
    return React.useContext(ArtifactPanelContext);
}

export function routeArtifactOpen(
    target: HausResourceTarget,
    title: string | undefined,
    {
        onOpen,
        onUnavailable,
        openArtifactPage,
    }: {
        onOpen: (target: HausResourceTarget) => void;
        onUnavailable?: () => void;
        openArtifactPage: DesktopArtifactOpen | undefined;
    }
) {
    if (openArtifactPage) {
        openDesktopArtifact(target, title, { onUnavailable, openArtifactPage });
    } else {
        onOpen(target);
    }
}

export function openDesktopArtifact(
    target: HausResourceTarget,
    title: string | undefined,
    {
        onUnavailable = showArtifactUnavailable,
        openArtifactPage,
    }: { onUnavailable?: () => void; openArtifactPage: DesktopArtifactOpen }
) {
    const agentId = 'agentId' in target ? target.agentId : undefined;
    if (agentId) {
        openArtifactPage({ ...target, agentId }, title);
    } else {
        onUnavailable();
    }
}

type DesktopArtifactOpen = (target: ArtifactPageTarget, title?: string) => void;

function showArtifactUnavailable() {
    toast.danger('File unavailable', {
        description: 'Only files in a Captain’s workspace open as tabs.',
    });
}
