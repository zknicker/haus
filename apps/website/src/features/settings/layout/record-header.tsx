import type * as React from 'react';
import { ProfileFacts } from '../../../components/ui/profile-facts.tsx';

export const recordMarkSize = 48;

export function RecordHeader({
    action,
    children,
    facts,
    icon,
    info,
    meta,
    title,
}: {
    action?: React.ReactNode;
    children?: React.ReactNode;
    facts?: React.ReactNode;
    icon: React.ReactNode;
    info?: React.ReactNode;
    meta?: React.ReactNode;
    title: React.ReactNode;
}) {
    return (
        <header className="flex min-w-0 flex-col gap-4">
            <div className="flex min-w-0 items-start gap-4">
                {icon}
                <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-center gap-1">
                    <div className="flex min-w-0 items-center gap-1">
                        <h1 className="text-foreground min-w-0 text-2xl font-semibold tracking-tight break-words">
                            {title}
                        </h1>
                        {info}
                    </div>
                    {meta ? (
                        <div className="text-muted min-w-0 text-sm break-words">{meta}</div>
                    ) : null}
                </div>
                {action ? <div className="shrink-0">{action}</div> : null}
            </div>
            {children}
            {facts ? <ProfileFacts>{facts}</ProfileFacts> : null}
        </header>
    );
}

export function RecordMark({ children }: { children: React.ReactNode }) {
    return (
        <span aria-hidden="true" className="record-mark">
            {children}
        </span>
    );
}
