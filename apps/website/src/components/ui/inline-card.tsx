import type * as React from 'react';
import { cn } from '../../lib/utils.ts';

export type InlineCardTone = 'bordered' | 'plain' | 'surface';

const toneClassName: Record<InlineCardTone, string> = {
    bordered: 'border border-border',
    plain: '',
    surface: 'bg-surface-secondary',
};

export interface InlineCardProps extends React.ComponentProps<'div'> {
    tone?: InlineCardTone;
}

export function InlineCard({ children, className, tone = 'surface', ...props }: InlineCardProps) {
    return (
        <div
            className={cn('card-shell', toneClassName[tone], className)}
            data-slot="inline-card"
            {...props}
        >
            {children}
        </div>
    );
}
