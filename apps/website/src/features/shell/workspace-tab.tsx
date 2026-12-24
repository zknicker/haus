import * as React from 'react';
import { cn } from '../../lib/utils.ts';

export function WorkspaceTab({
    action,
    active,
    children,
    className,
    kind,
    ref,
    ...rest
}: Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> & {
    action?: React.ReactNode;
    active: boolean;
    children: React.ReactNode;
    kind: string;
    ref?: React.Ref<HTMLDivElement>;
}) {
    return (
        <div
            {...rest}
            className={cn('workspace-tab', className)}
            data-active={active}
            data-kind={kind}
            ref={ref}
        >
            {children}
            {action}
        </div>
    );
}

export function WorkspaceTabMark({ children }: { children: React.ReactNode }) {
    return <span className="workspace-tab__mark">{children}</span>;
}

export function WorkspaceTabLabel({ children }: { children: string }) {
    const ref = React.useRef<HTMLSpanElement>(null);
    const [overflowing, setOverflowing] = React.useState(false);
    React.useLayoutEffect(() => {
        const label = ref.current;
        if (!label) {
            return;
        }
        const measure = () => setOverflowing(label.scrollWidth > label.clientWidth);
        const observer = new ResizeObserver(measure);
        observer.observe(label);
        return () => observer.disconnect();
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new title can overflow at the same box size, which no resize reports.
    }, [children]);
    return (
        <span
            className="workspace-tab__label"
            data-overflowing={overflowing || undefined}
            ref={ref}
        >
            {children}
        </span>
    );
}

export function WorkspaceTabAction({ children }: { children: React.ReactNode }) {
    return <span className="workspace-tab__action">{children}</span>;
}
