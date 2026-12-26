import type { Project } from '@haus/api';
import { Button, Dropdown, Label } from '@heroui/react';
import {
    ArchiveIcon,
    ArchiveRestoreIcon,
    Delete02Icon,
    MoreHorizontalIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { useProjectActions } from './use-project-actions.tsx';

export function ProjectBandMenu({ project, slug }: { project: Project; slug: string }) {
    const navigate = useNavigate();
    const actions = useProjectActions(project, () =>
        navigate(serverSettingsSectionRoute(slug, 'projects'), { replace: true })
    );
    const archived = Boolean(project.archivedAt);

    return (
        <>
            <Dropdown>
                <Button aria-label={`${project.name} actions`} isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                </Button>
                <Dropdown.Popover placement="bottom end">
                    <Dropdown.Menu>
                        <Dropdown.Item
                            id={archived ? 'restore' : 'archive'}
                            key={archived ? 'restore' : 'archive'}
                            onAction={archived ? actions.restore : actions.archive}
                            textValue={archived ? 'Restore project' : 'Archive project'}
                        >
                            <Icon
                                aria-hidden="true"
                                icon={archived ? ArchiveRestoreIcon : ArchiveIcon}
                                size={16}
                            />
                            <Label>{archived ? 'Restore project' : 'Archive project'}</Label>
                        </Dropdown.Item>
                        <Dropdown.Item
                            id="delete"
                            onAction={actions.askToDelete}
                            textValue="Delete project"
                            variant="danger"
                        >
                            <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                            <Label>Delete project</Label>
                        </Dropdown.Item>
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            {actions.dialogs}
        </>
    );
}
