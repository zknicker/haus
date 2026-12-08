import type * as React from 'react';
import { cn } from '../../lib/utils.ts';

export function PageColumn({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 pt-8 pb-16',
                className
            )}
            {...props}
        />
    );
}
