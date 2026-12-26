import type { Task } from '@haus/api';
import { Dropdown, Label, Separator } from '@heroui/react';
import {
    Archive02Icon,
    ArrowTurnBackwardIcon,
    ArrowUpRight01Icon,
    CheckmarkCircle02Icon,
    Copy01Icon,
    CopyLinkIcon,
    PencilEdit02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { useCompleteTask } from '../../hooks/tasks/use-complete-task.ts';
import { useSetTaskArchived } from '../../hooks/tasks/use-set-task-archived.ts';
import { copyTaskId, copyTaskReference } from './copy-task-reference.ts';

export function TaskMenuSections({
    onOpenPage,
    onRename,
    task,
}: {
    onOpenPage?: () => void;
    onRename?: () => void;
    task: Task;
}) {
    const complete = useCompleteTask(task);
    const setArchived = useSetTaskArchived();
    const archived = task.archivedAt !== null;

    return (
        <>
            <Dropdown.Section>
                {onOpenPage ? (
                    <Dropdown.Item id="open-page" onAction={onOpenPage} textValue="Open Task page">
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={16} />
                        <Label>Open Task page</Label>
                    </Dropdown.Item>
                ) : null}
                {onRename ? (
                    <Dropdown.Item id="rename" onAction={onRename} textValue="Rename">
                        <Icon aria-hidden="true" icon={PencilEdit02Icon} size={16} />
                        <Label>Rename</Label>
                    </Dropdown.Item>
                ) : null}
                <Dropdown.Item
                    id="copy-reference"
                    onAction={() => copyTaskReference(task)}
                    textValue="Copy reference"
                >
                    <Icon aria-hidden="true" icon={CopyLinkIcon} size={16} />
                    <Label>Copy reference</Label>
                </Dropdown.Item>
                <Dropdown.Item
                    id="copy-id"
                    onAction={() => copyTaskId(task)}
                    textValue="Copy task id"
                >
                    <Icon aria-hidden="true" icon={Copy01Icon} size={16} />
                    <Label>Copy task id</Label>
                </Dropdown.Item>
            </Dropdown.Section>
            <Separator />
            <Dropdown.Section>
                {!archived && complete && task.chatId && task.activity === 'idle' ? (
                    <Dropdown.Item
                        id="complete"
                        onAction={complete.submit}
                        textValue={complete.label}
                    >
                        <Icon aria-hidden="true" icon={CheckmarkCircle02Icon} size={16} />
                        <Label>{complete.label}</Label>
                    </Dropdown.Item>
                ) : null}
                <Dropdown.Item
                    id={archived ? 'restore' : 'archive'}
                    key={archived ? 'restore' : 'archive'}
                    isDisabled={task.chatId === null}
                    onAction={() => setArchived(task, !archived)}
                    textValue={archived ? 'Restore' : 'Archive'}
                >
                    <Icon
                        aria-hidden="true"
                        icon={archived ? ArrowTurnBackwardIcon : Archive02Icon}
                        size={16}
                    />
                    <Label>{archived ? 'Restore' : 'Archive'}</Label>
                </Dropdown.Item>
            </Dropdown.Section>
        </>
    );
}
