import { useEffect } from 'react';
import { usePane, usePanePresence } from '../desktop-panes/pane-presence.ts';

const baseTitle = 'Haus';

export function useWindowTitle(title: string | null | undefined) {
    const onRight = usePane() === 'secondary';
    useEffect(() => {
        if (!title || onRight) {
            return;
        }

        document.title = `${title} — ${baseTitle}`;
        return () => {
            document.title = baseTitle;
        };
    }, [onRight, title]);
}

export function WindowTitle({ title }: { title: string }) {
    const shown = usePanePresence().shown;
    useWindowTitle(shown ? title : null);
    return null;
}
