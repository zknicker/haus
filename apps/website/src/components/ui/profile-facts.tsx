import type React from 'react';
import { cn } from '../../lib/utils.ts';

export function ProfileFacts({ children }: { children: React.ReactNode }) {
    return <dl className="flex min-w-0 flex-wrap items-end gap-x-8 gap-y-3 text-sm">{children}</dl>;
}

export function ProfileFact({
    className,
    label,
    value,
}: {
    className?: string;
    label: React.ReactNode;
    value: React.ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-col items-start gap-0.5 text-start leading-5">
            <dt className="text-muted order-2 truncate font-medium">{label}</dt>
            <dd
                className={cn(
                    'text-foreground order-1 flex min-w-0 items-center truncate font-semibold',
                    className
                )}
            >
                {value}
            </dd>
        </div>
    );
}
