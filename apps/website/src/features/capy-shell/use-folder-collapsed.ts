import * as React from 'react';

export function useFolderCollapsed(folderId: string) {
    const key = `${storageKeyPrefix}${folderId}`;
    const [collapsed, setCollapsed] = React.useState(() => readCollapsed(key));
    const toggle = React.useCallback(() => {
        setCollapsed((current) => {
            writeCollapsed(key, !current);
            return !current;
        });
    }, [key]);
    return [collapsed, toggle] as const;
}

const storageKeyPrefix = 'haus.sidebar.captain-folder-collapsed.';

function readCollapsed(key: string) {
    try {
        return globalThis.window?.localStorage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function writeCollapsed(key: string, collapsed: boolean) {
    try {
        if (collapsed) {
            globalThis.window?.localStorage.setItem(key, '1');
        } else {
            globalThis.window?.localStorage.removeItem(key);
        }
    } catch {
        return;
    }
}
