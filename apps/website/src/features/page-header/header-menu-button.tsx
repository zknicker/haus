import { Button, Dropdown, Tooltip } from '@heroui/react';
import type { IconSvgElement } from '@hugeicons/react';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';

export function HeaderMenuButton({
    children,
    count = 0,
    icon,
    label,
}: {
    children: React.ReactNode;
    count?: number;
    icon: IconSvgElement;
    label: string;
}) {
    return (
        <Dropdown>
            <Tooltip delay={0}>
                <Button
                    aria-label={count > 0 ? `${label} (${count} on)` : label}
                    isIconOnly={count === 0}
                    size="sm"
                    variant="ghost"
                >
                    <Icon aria-hidden="true" icon={icon} size={16} />
                    {count > 0 ? <span className="tabular-nums">{count}</span> : null}
                </Button>
                <TooltipGroupContent>{label}</TooltipGroupContent>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">{children}</Dropdown.Popover>
        </Dropdown>
    );
}
