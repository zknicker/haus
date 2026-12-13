import * as React from 'react';
import { cn } from '../../lib/utils.ts';

function ActionCardRoot({
    actionKind,
    actionStatus,
    className,
    ...props
}: React.ComponentProps<'article'> & {
    actionKind: string;
    actionStatus: string;
}) {
    return (
        <article
            className={cn(
                'card-shell border-separator bg-nested-surface mt-1.5 flex w-full max-w-(--chat-card-width) flex-col gap-2 border p-3',
                className
            )}
            data-action-kind={actionKind}
            data-action-status={actionStatus}
            data-slot="action-card"
            {...props}
        />
    );
}

function ActionCardHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div className={cn('flex items-start gap-3', className)} data-slot="header" {...props} />
    );
}

function ActionCardMark({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('shrink-0', className)} data-slot="mark" {...props} />;
}

function ActionCardContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('flex min-w-0 flex-1 flex-col', className)}
            data-slot="content"
            {...props}
        />
    );
}

function ActionCardTitle({ children, className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'text-foreground flex min-w-0 items-center gap-2 text-sm leading-5 font-medium',
                className
            )}
            data-slot="title"
            {...props}
        >
            {React.Children.map(children, (child) =>
                typeof child === 'string' || typeof child === 'number' ? (
                    <span className="min-w-0 truncate">{child}</span>
                ) : (
                    child
                )
            )}
        </div>
    );
}

function ActionCardStatus({ className, ...props }: React.ComponentProps<'span'>) {
    return <span className={cn('ml-auto shrink-0', className)} data-slot="status" {...props} />;
}

function ActionCardDescription({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('text-muted min-w-0 truncate text-sm leading-5', className)}
            data-slot="description"
            {...props}
        />
    );
}

const metaTones = {
    danger: 'text-danger',
    muted: 'text-muted',
    warning: 'text-warning',
} as const;

function ActionCardMeta({
    className,
    tone = 'muted',
    ...props
}: React.ComponentProps<'div'> & { tone?: keyof typeof metaTones }) {
    return (
        <div
            className={cn(
                'block min-w-0 truncate text-sm leading-5 [&>svg]:me-1.5 [&>svg]:inline [&>svg]:size-3.5 [&>svg]:align-middle',
                metaTones[tone],
                className
            )}
            data-slot="meta"
            {...props}
        />
    );
}

function ActionCardActions({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('mt-2 flex flex-wrap items-center gap-2', className)}
            data-slot="actions"
            {...props}
        />
    );
}

export const ActionCard = Object.assign(ActionCardRoot, {
    Actions: ActionCardActions,
    Content: ActionCardContent,
    Description: ActionCardDescription,
    Header: ActionCardHeader,
    Mark: ActionCardMark,
    Meta: ActionCardMeta,
    Status: ActionCardStatus,
    Title: ActionCardTitle,
});
