import type { Task } from '@haus/api';
import { Button, Dropdown } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-solid-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { RenameTaskDialog } from './rename-task-dialog.tsx';
import { TaskMenuSections } from './task-menu-sections.tsx';

export function TaskMenu({
    children,
    onOpenPage,
    task,
}: {
    children?: React.ReactNode;
    onOpenPage?: () => void;
    task: Task;
}) {
    const [renaming, setRenaming] = React.useState(false);
    return (
        <>
            <Dropdown>
                <Button aria-label={`${task.title} actions`} isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={20} />
                </Button>
                <Dropdown.Popover placement="bottom end">
                    <Dropdown.Menu aria-label={`${task.title} actions`}>
                        {children}
                        <TaskMenuSections
                            onOpenPage={onOpenPage}
                            onRename={() => setRenaming(true)}
                            task={task}
                        />
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            {renaming ? <RenameTaskDialog onClose={() => setRenaming(false)} task={task} /> : null}
        </>
    );
}
