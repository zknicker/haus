import { Sidebar } from '@heroui-pro/react';
import { Dropdown } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';

export function RowMoreActions({
    children,
    label,
    menu,
}: {
    children?: React.ReactNode;
    label: string;
    menu: React.ReactNode;
}) {
    return (
        <Sidebar.MenuActions>
            {children}
            <Dropdown>
                <Sidebar.MenuAction aria-label={`More actions for ${label}`}>
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                </Sidebar.MenuAction>
                <Dropdown.Popover placement="bottom start">{menu}</Dropdown.Popover>
            </Dropdown>
        </Sidebar.MenuActions>
    );
}
