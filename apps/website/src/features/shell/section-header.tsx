import type { ReactNode } from 'react';

export const bandHeightClassName = 'app-shell-band h-[var(--app-shell-band-height)]';

export const shellBandIconSize = 24;

export const sidebarActionIconSize = 20;

export function SectionBar({ children }: { children?: ReactNode }) {
    return (
        <header className={`flex ${bandHeightClassName} shrink-0 items-center px-3`}>
            {children}
        </header>
    );
}

export function SectionHeader({
    children,
    leading,
    meta,
}: {
    children?: ReactNode;
    leading?: ReactNode;
    meta?: ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-1 items-center gap-3">
            {leading}
            {meta}
            {children ? (
                <div className="ms-auto flex min-w-0 items-center gap-2">{children}</div>
            ) : null}
        </div>
    );
}
