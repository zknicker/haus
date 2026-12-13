import type React from 'react';
import { cn } from '../../../lib/utils.ts';

export function SettingsPageHeader({
    aside,
    className,
    info,
    meta,
    title,
    ...props
}: Omit<React.ComponentProps<'header'>, 'title'> & {
    aside?: React.ReactNode;
    info?: React.ReactNode;
    meta?: React.ReactNode;
    title: React.ReactNode;
}) {
    return (
        <header
            className={cn(
                'flex min-w-0 flex-wrap items-end justify-between gap-x-8 gap-y-3',
                className
            )}
            {...props}
        >
            <div className="min-w-0">
                <div className="flex items-center gap-1">
                    <h1
                        className={cn(
                            'text-foreground text-2xl font-semibold tracking-tight',
                            meta ? 'leading-7' : undefined
                        )}
                    >
                        {title}
                    </h1>
                    {info}
                </div>
                {meta ? <div className="mt-1">{meta}</div> : null}
            </div>
            {aside}
        </header>
    );
}
