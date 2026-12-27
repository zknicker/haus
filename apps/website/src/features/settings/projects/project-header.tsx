import type { Project } from '@haus/api';
import { Chip } from '@heroui/react';
import { useProjectUpdate } from '../../../hooks/projects/use-project-update.ts';
import type { ProjectAppearance } from '../../chats/project-appearance-fields.tsx';
import { ProjectAppearancePicker } from '../../chats/project-appearance-picker.tsx';
import { RecordHeader } from '../layout/record-header.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { appearanceChange } from './appearance-change.ts';

export function ProjectHeader({ project }: { project: Project }) {
    const { error, update } = useProjectUpdate(project);
    const appearance = { color: project.color, icon: project.icon };
    const pick = (next: ProjectAppearance) => {
        const change = appearanceChange(appearance, next);
        if (Object.keys(change).length > 0) {
            update(change).catch(() => undefined);
        }
    };

    return (
        <RecordHeader
            icon={
                <ProjectAppearancePicker
                    appearance={appearance}
                    isDisabled={Boolean(project.archivedAt)}
                    onChange={pick}
                    size="header"
                />
            }
            meta={
                project.archivedAt ? (
                    <Chip color="warning" size="sm" variant="soft">
                        <Chip.Label>Archived</Chip.Label>
                    </Chip>
                ) : null
            }
            title={project.name}
        >
            <SettingsRowError>{error?.message}</SettingsRowError>
        </RecordHeader>
    );
}
