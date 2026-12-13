import type React from 'react';

export function MemberProfileHeader({
    action,
    avatar,
    badges,
    children,
    description,
    headingLevel = 1,
    name,
    subtitle,
    trailing,
}: {
    action?: React.ReactNode;
    avatar: React.ReactNode;
    badges?: React.ReactNode;
    children?: React.ReactNode;
    description?: React.ReactNode;
    headingLevel?: 1 | 2;
    name: React.ReactNode;
    subtitle?: React.ReactNode;
    trailing?: React.ReactNode;
}) {
    const Heading = headingLevel === 1 ? 'h1' : 'h2';

    return (
        <header className="flex min-w-0 flex-col gap-4">
            <div className="flex min-w-0 items-center gap-4">
                {avatar}
                <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                        <Heading className="text-foreground min-w-0 truncate text-2xl font-semibold tracking-tight">
                            {name}
                        </Heading>
                        {badges}
                    </div>
                    {subtitle || description ? (
                        <p className="text-muted min-w-0 truncate text-sm">
                            {subtitle}
                            {subtitle && description ? ' · ' : null}
                            {description}
                        </p>
                    ) : null}
                </div>
                {action || trailing ? (
                    <div className="flex shrink-0 flex-col items-end gap-1.5 ps-4">
                        {action}
                        {trailing ? <span className="text-muted text-sm">{trailing}</span> : null}
                    </div>
                ) : null}
            </div>
            {children ? <div className="w-full min-w-0">{children}</div> : null}
        </header>
    );
}
