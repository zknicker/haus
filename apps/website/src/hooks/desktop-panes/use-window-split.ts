import * as React from 'react';
import { useOptionalDesktopPanes } from './desktop-panes-context.ts';

export function useWindowSplit() {
    const store = useOptionalDesktopPanes()?.store;
    const read = () => Boolean(store?.snapshot().secondary);
    return React.useSyncExternalStore(store?.subscribe ?? listenToNothing, read, read);
}

function listenToNothing() {
    return () => undefined;
}
