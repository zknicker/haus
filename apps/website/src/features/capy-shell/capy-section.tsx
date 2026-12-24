import { ArrowDown01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useCollapsed } from '../../hooks/shell/use-collapsed.ts';
import { cn } from '../../lib/utils.ts';

export function CapySection({
    actions,
    children,
    id,
    label,
    unread,
}: {
    actions?: React.ReactNode;
    children?: React.ReactNode;
    id: string;
    label: string;
    unread?: React.ReactNode;
}) {
    const [collapsed, toggle] = useCollapsed(`haus.sidebar.section-collapsed.${id}`);
    const labelId = React.useId();

    return (
        <section aria-labelledby={labelId} className="flex flex-col gap-1">
            <CapySectionHeader
                actions={actions}
                collapsed={collapsed}
                label={label}
                labelId={labelId}
                onToggle={toggle}
                unread={collapsed ? unread : null}
            />
            {children ? <div className={collapsed ? 'hidden' : undefined}>{children}</div> : null}
        </section>
    );
}

export const CapySectionHeader = React.memo(function CapySectionHeader({
    actions,
    collapsed,
    label,
    labelId,
    onToggle,
    tone = 'section',
    unread,
}: {
    actions?: React.ReactNode;
    collapsed: boolean;
    label: string;
    labelId: string;
    onToggle: () => void;
    tone?: 'folder' | 'section';
    unread?: React.ReactNode;
}) {
    return (
        <div className="capy-section-header group/section flex min-h-7 items-center ps-(--sidebar-mark-inset)">
            <button
                aria-expanded={!collapsed}
                className={cn(
                    'text-muted hover:text-foreground flex min-w-0 cursor-[var(--cursor-interactive)] items-center gap-1 rounded-md text-sm',
                    tone === 'section' && 'font-medium'
                )}
                id={labelId}
                onClick={onToggle}
                type="button"
            >
                <span className="truncate">{label}</span>
                <Icon
                    aria-hidden="true"
                    className={cn(
                        'shrink-0 transition-[opacity,rotate] duration-150',
                        collapsed
                            ? '-rotate-90'
                            : 'opacity-0 group-focus-within/section:opacity-100 group-hover/section:opacity-100'
                    )}
                    icon={ArrowDown01Icon}
                    size={12}
                />
            </button>
            {unread ? <div className="ms-auto">{unread}</div> : null}
            {actions ? <div className="capy-section-header__actions">{actions}</div> : null}
        </div>
    );
});
