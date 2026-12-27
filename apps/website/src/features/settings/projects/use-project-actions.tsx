import type { Project } from '@haus/api';
import { toast } from '@heroui/react';
import * as React from 'react';
import {
    useProjectArchived,
    useProjectDelete,
} from '../../../hooks/projects/use-project-lifecycle.ts';
import { savedOrThrow } from '../../../lib/instant-write.ts';
import { projectRefusalCode } from '../../../lib/project-homes.ts';
import { DeleteDialog } from '../../../routes/app/delete-dialog.tsx';
import {
    type ProjectRehomeAction,
    ProjectRehomeDialog,
} from '../../chats/project-rehome-dialog.tsx';

export function useProjectActions(project: Project, onDeleted: () => void) {
    const setArchived = useProjectArchived();
    const deletion = useProjectDelete();
    const [open, setOpen] = React.useState<'delete' | { rehome: ProjectRehomeAction } | null>(null);
    const close = () => setOpen(null);

    const move = async (archived: boolean) => {
        const outcome = await setArchived(project, archived);
        if (outcome.saved) {
            toast.success(archived ? 'Project archived' : 'Project restored');
        }
        return outcome;
    };
    const archive = async () => {
        if (project.homeAgentIds.length > 0) {
            setOpen({ rehome: 'archive' });
            return;
        }
        await report(true);
    };
    const report = async (archived: boolean) => {
        const outcome = await move(archived);
        if (outcome.saved || !outcome.error) {
            return;
        }
        if (projectRefusalCode(outcome.error) === 'PROJECT_HAS_AGENTS') {
            setOpen({ rehome: 'archive' });
            return;
        }
        toast.danger('Project update failed', { description: outcome.error.message });
    };
    const remove = () =>
        deletion
            .mutateAsync({
                confirmation: project.name,
                projectId: project.id,
                serverId: project.serverId,
            })
            .then(onDeleted);

    return {
        archive: () => void archive(),
        askToDelete: () => {
            deletion.reset();
            setOpen('delete');
        },
        dialogs:
            open === 'delete' ? (
                <DeleteDialog
                    confirmation={project.name}
                    description="This permanently deletes the project, its Issues, and its Tasks with their messages and attachments. This cannot be undone."
                    error={deletion.error?.message}
                    onConfirm={() => {
                        remove().catch((error: unknown) => {
                            if (projectRefusalCode(error) === 'PROJECT_HAS_AGENTS') {
                                setOpen({ rehome: 'delete' });
                            }
                        });
                    }}
                    onOpenChange={(isOpen) => {
                        if (!isOpen) {
                            close();
                        }
                    }}
                    pending={deletion.isPending}
                    title="Delete project"
                />
            ) : open ? (
                <ProjectRehomeDialog
                    action={open.rehome}
                    onClose={close}
                    onContinue={() =>
                        open.rehome === 'archive' ? savedOrThrow(move(true)) : remove()
                    }
                    project={project}
                />
            ) : null,
        restore: () => void report(false),
    };
}
