import { ItemCard, PressableFeedback } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { cn } from '../../lib/utils.ts';

export const stripMarkSize = 32;

export function StripListRow({
    children,
    label,
    onOpen,
    tone = 'default',
}: {
    children: ReactNode;
    label: string;
    onOpen: () => void;
    tone?: 'default' | 'warning';
}) {
    return (
        <ItemCard<'button'>
            aria-label={label}
            className={cn(
                'focus-visible:ring-focus relative w-full cursor-(--cursor-interactive) overflow-hidden text-left outline-none focus-visible:ring-2 focus-visible:ring-inset',
                tone === 'warning' && 'item-card--strip-warning'
            )}
            onClick={onOpen}
            render={(props) => <button type="button" {...props} {...opensPlace} />}
        >
            <PressableFeedback.Highlight />
            {children}
        </ItemCard>
    );
}

export function StripListMark({ children }: { children: ReactNode }) {
    return <span className="flex shrink-0">{children}</span>;
}
