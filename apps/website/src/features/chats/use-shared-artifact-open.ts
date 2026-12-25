import type * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useOptionalDesktopPanes } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { opensPlaceAttribute } from '../../hooks/desktop-panes/open-gesture.ts';
import { artifactPath } from '../artifacts/artifact-format.ts';
import type { SharedArtifactLinkTarget } from './shared-artifact-link.ts';

export function useSharedArtifactOpen(slug: string, target: SharedArtifactLinkTarget) {
    const navigate = useNavigate();
    const desktop = useOptionalDesktopPanes() !== null;
    const href = artifactPath(slug, target.artifactId, target.revisionId);
    return {
        [opensPlaceAttribute]: '',
        href,
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
            if (!desktop && isModifiedClick(event)) {
                return;
            }
            event.preventDefault();
            navigate(href);
        },
    };
}

function isModifiedClick(event: React.MouseEvent) {
    return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}
