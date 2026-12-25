import * as React from 'react';
import { currentOpenGesture } from '../../hooks/desktop-panes/open-gesture.ts';

export const PullRequestPanelContext = React.createContext<((url: string) => boolean) | null>(null);

export function usePullRequestPanel() {
    const show = React.use(PullRequestPanelContext);
    return (url: string) => currentOpenGesture() === 'auto' && show?.(url) === true;
}
