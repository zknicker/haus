import type * as React from 'react';
import { RouterProvider } from 'react-aria-components';
import { useSettingsPageOpener } from '../../hooks/shell/use-settings-opener.ts';

export function DialogSettingsLinks({
    children,
    onLeave,
}: {
    children: React.ReactNode;
    onLeave: () => void;
}) {
    const openSettingsPage = useSettingsPageOpener();
    return (
        <RouterProvider
            navigate={(path) => {
                onLeave();
                openSettingsPage(path);
            }}
        >
            {children}
        </RouterProvider>
    );
}
