import type { Agent, Project } from '@haus/api';
import { AlertDialog, Button, Label } from '@heroui/react';
import * as React from 'react';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useAgentHomeMove } from '../../hooks/projects/use-agent-home-move.ts';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { savedOrThrow } from '../../lib/instant-write.ts';
import { projectCaptains } from '../../lib/project-homes.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { ProjectSelect } from './project-select.tsx';

export type ProjectRehomeAction = 'archive' | 'delete';

export function ProjectRehomeDialog({
    action,
    onClose,
    onContinue,
    project,
}: {
    action: ProjectRehomeAction;
    onClose: () => void;
    onContinue: () => Promise<unknown>;
    project: Project;
}) {
    const projects = useProjects(project.serverId);
    const agents = useAgents(project.serverId);
    const { moveHome } = useAgentHomeMove(project.serverId);
    const [pending, startTransition] = React.useTransition();
    const [error, setError] = React.useState<string | null>(null);
    const [target, setTarget] = React.useState<string | null>(null);
    const { captains } = projectCaptains(projects.data ?? [], agents.data ?? [], project.id);
    const [asked, setAsked] = React.useState<readonly Agent[]>();
    const named = asked ?? captains;
    const names = new Intl.ListFormat(undefined, { type: 'conjunction' }).format(
        named.map((agent) => agent.displayName)
    );

    const confirm = () =>
        startTransition(async () => {
            if (!target) {
                return;
            }
            setError(null);
            setAsked(named);
            try {
                for (const agent of captains) {
                    await savedOrThrow(moveHome(agent.id, target));
                }
                await onContinue();
                onClose();
            } catch (cause) {
                setError(cause instanceof Error ? cause.message : `The ${action} failed.`);
            }
        });

    return (
        <AlertDialog.Backdrop
            isDismissable={!pending}
            isOpen
            onOpenChange={(open) => !open && onClose()}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="warning" />
                        <AlertDialog.Heading>Move Captains first?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        <div className="grid gap-4">
                            <p>
                                {project.name} has {names || 'Captains'}. Choose where they go
                                before you {action} it.
                            </p>
                            <ProjectSelect
                                except={project.id}
                                fullWidth
                                isDisabled={pending}
                                onSelect={setTarget}
                                serverId={project.serverId}
                                value={target}
                            >
                                <Label>Move them to</Label>
                            </ProjectSelect>
                            <SettingsRowError>{error}</SettingsRowError>
                        </div>
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button isDisabled={pending} slot="close" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            isDisabled={!target || named.length === 0}
                            isPending={pending}
                            onPress={confirm}
                            variant={action === 'delete' ? 'danger' : 'primary'}
                        >
                            Move and {action}
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
