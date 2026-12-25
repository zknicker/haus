import * as React from 'react';
import { DesktopShellContext } from '../../features/shell/use-pane-navigator.ts';
import {
    type ArtifactPageTarget,
    artifactPagePath,
    filesPagePath,
} from '../../routes/app/desktop-page-paths.ts';
import { useOptionalDesktopPanes } from './desktop-panes-context.ts';
import { currentOpenGesture, type OpenGesture } from './open-gesture.ts';
import { openWithGesture } from './pane-navigation.ts';
import { usePane } from './pane-presence.ts';

export interface DesktopPageOpeners {
    openArtifact: (target: ArtifactPageTarget, title?: string) => void;
    openFiles: (chatId: string) => void;
    openPage: (path: string, gesture?: OpenGesture) => void;
}

export function useDesktopPageOpeners() {
    const panes = useOptionalDesktopPanes();
    const slug = React.use(DesktopShellContext)?.server.slug;
    const pane = usePane();
    return React.useMemo<DesktopPageOpeners | null>(() => {
        if (!(panes && slug)) {
            return null;
        }
        const openPage = (path: string, gesture = currentOpenGesture()) =>
            openWithGesture(panes, pane, { kind: 'app', path }, gesture);
        return {
            openArtifact: (target, title) => openPage(artifactPagePath(slug, target, title)),
            openFiles: (chatId) => openPage(filesPagePath(slug, chatId)),
            openPage,
        };
    }, [pane, panes, slug]);
}
