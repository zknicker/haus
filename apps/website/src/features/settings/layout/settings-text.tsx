import type React from 'react';
import { cn } from '../../../lib/utils.ts';

export function SettingsFact({
    children,
    className,
    title,
}: {
    children: React.ReactNode;
    className?: string;
    title?: string;
}) {
    return (
        <span className={cn('text-muted text-sm', className)} data-selectable-text="" title={title}>
            {children}
        </span>
    );
}

export function SettingsRowError({ children }: { children?: React.ReactNode }) {
    if (!children) {
        return null;
    }

    return (
        <p className="text-danger mt-1 text-sm" data-selectable-text="" role="alert">
            {children}
        </p>
    );
}

export function SettingsRowWarning({ children }: { children?: React.ReactNode }) {
    if (!children) {
        return null;
    }

    return <p className="text-warning mt-1 text-sm">{children}</p>;
}
