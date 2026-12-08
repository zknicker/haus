'use client';

import type React from 'react';
import { cn } from '../../lib/utils.ts';

export function AppShell({ className, ...props }: React.ComponentProps<'div'>): React.ReactElement {
    return (
        <div
            className={cn(
                'app-shell group/app-shell text-foreground relative flex min-h-screen flex-col overflow-hidden bg-(--app-shell-ground) md:h-dvh md:min-h-0 md:overscroll-none',
                className
            )}
            data-slot="app-shell"
            {...props}
        />
    );
}

export function AppShellDragRegion({
    className,
    ...props
}: React.ComponentProps<'div'>): React.ReactElement {
    return (
        <div
            aria-hidden="true"
            className={cn(
                'app-shell-drag-region pointer-events-none absolute top-0 left-0 z-30 h-(--app-shell-drag-height) w-full cursor-default',
                className
            )}
            data-slot="app-shell-drag-region"
            data-window-drag-region=""
            {...props}
        />
    );
}
