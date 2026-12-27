import { Button, Tooltip } from '@heroui/react';
import { ArrowExpandIcon, ArrowShrinkIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { UNSAFE_PortalProvider } from 'react-aria';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { cn } from '../../../lib/utils.ts';

export function LiveDialog({
    children,
    className,
    label,
    large,
    onCancel,
}: {
    children: React.ReactNode;
    className?: string;
    label: string;
    large: boolean;
    onCancel: () => void;
}) {
    const overlay = React.useRef<HTMLDialogElement>(null);
    React.useLayoutEffect(() => {
        const dialog = overlay.current;
        if (!dialog) {
            return;
        }
        if (large) {
            dialog.showModal();
        } else {
            dialog.open = true;
        }
        return () => dialog.close();
    }, [large]);
    return (
        <dialog
            ref={overlay}
            aria-label={label}
            className={cn(
                'bg-background text-foreground m-0 h-full max-h-none min-h-0 w-full max-w-none flex-col gap-3 border-0 p-3 outline-none open:flex',
                large ? 'fixed inset-0' : 'relative',
                className
            )}
            onCancel={(event) => {
                event.preventDefault();
                onCancel();
            }}
        >
            <UNSAFE_PortalProvider getContainer={large ? () => overlay.current : null}>
                {children}
            </UNSAFE_PortalProvider>
        </dialog>
    );
}

export function LiveDialogBar({
    children,
    icon,
    title,
}: {
    children: React.ReactNode;
    icon: React.ComponentProps<typeof Icon>['icon'];
    title: string;
}) {
    return (
        <div className="live-dialog-bar" data-window-drag-region="">
            <Icon aria-hidden="true" className="text-muted" icon={icon} size={16} />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h2>
            {children}
        </div>
    );
}

export function LiveExpandButton({
    expanded,
    onChange,
}: {
    expanded: boolean;
    onChange: (expanded: boolean) => void;
}) {
    const label = expanded ? 'Show in panel' : 'Expand';
    return (
        <Tooltip>
            <Button
                aria-label={label}
                isIconOnly
                onPress={() => onChange(!expanded)}
                size="sm"
                variant="ghost"
            >
                <Icon icon={expanded ? ArrowShrinkIcon : ArrowExpandIcon} size={16} />
            </Button>
            <TooltipGroupContent>{label}</TooltipGroupContent>
        </Tooltip>
    );
}
