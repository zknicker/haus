import type * as React from 'react';
import { cn } from '../../lib/utils.ts';
import { type MentionAppearance, MentionAppearanceIcon } from './mention-appearance.tsx';

export function ReferencePreviewHeader({
    children,
    mark,
    meta,
    title,
}: {
    children?: React.ReactNode;
    mark: React.ReactNode;
    meta: string | null;
    title: string;
}) {
    return (
        <header className="flex min-w-0 flex-col gap-1.5">
            <div className="haus-hover-card__identity flex min-w-0 items-center gap-1.5">
                {mark}
                <div className="flex min-w-0 items-baseline gap-1.5">
                    <strong className="text-foreground truncate text-sm font-semibold">
                        {title}
                    </strong>
                    {meta ? <span className="text-muted shrink-0 text-xs">· {meta}</span> : null}
                </div>
            </div>
            {children}
        </header>
    );
}

export function ReferencePreviewMark({
    appearance,
    className,
}: {
    appearance: MentionAppearance;
    className?: string;
}) {
    return (
        <MentionAppearanceIcon
            agentAvatar={appearance.agentAvatar}
            channelAppearance={appearance.channelAppearance}
            className={cn('size-[18px] shrink-0', className)}
            icon={appearance.icon}
            iconDataUrl={appearance.iconDataUrl}
        />
    );
}

export function ReferencePreviewText({
    children,
    className,
    tone = 'muted',
}: {
    children: React.ReactNode;
    className?: string;
    tone?: 'foreground' | 'muted';
}) {
    return (
        <p
            className={cn(
                'text-sm leading-normal',
                tone === 'muted' ? 'text-muted' : 'text-foreground',
                className
            )}
        >
            {children}
        </p>
    );
}
