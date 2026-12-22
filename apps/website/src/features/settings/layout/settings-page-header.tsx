import type { ReactNode } from 'react';

export function SettingsPageHeader({ action, title }: { action?: ReactNode; title: string }) {
    return (
        <header className="flex items-center justify-between gap-4">
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">{title}</h1>
            {action}
        </header>
    );
}
