import { useEffect } from 'react';
import { useTabPresence } from '../desktop-tabs/tab-presence.ts';

const baseTitle = 'Haus';

export function useWindowTitle(title: string | null | undefined) {
    useEffect(() => {
        if (!title) {
            return;
        }

        document.title = `${title} — ${baseTitle}`;
        return () => {
            document.title = baseTitle;
        };
    }, [title]);
}

export function WindowTitle({ title }: { title: string }) {
    const shown = useTabPresence().shown;
    useWindowTitle(shown ? title : null);
    return null;
}
