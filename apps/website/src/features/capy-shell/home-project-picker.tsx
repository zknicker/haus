import type { Chat } from '@haus/api';
import { InlineSelect } from '@heroui-pro/react';
import { Label, ListBox } from '@heroui/react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';

export type HomeProject = Pick<Chat, 'color' | 'icon' | 'id' | 'name' | 'participantAgentIds'>;

export function HomeProjectPicker({
    onChange,
    project,
    projects,
}: {
    onChange: (projectId: string) => void;
    project: HomeProject | undefined;
    projects: readonly HomeProject[];
}) {
    return (
        <InlineSelect
            aria-label="Project"
            onChange={(next) => {
                if (next !== null) {
                    onChange(String(next));
                }
            }}
            value={project?.id ?? null}
        >
            <InlineSelect.Trigger>
                {project ? (
                    <ChannelIconBox color={project.color} icon={project.icon} size="inline" />
                ) : null}
                <InlineSelect.Value>{() => project?.name ?? 'Project'}</InlineSelect.Value>
                <InlineSelect.Indicator />
            </InlineSelect.Trigger>
            <InlineSelect.Popover className="w-64" placement="bottom start">
                <ListBox>
                    {projects.map((entry) => (
                        <ListBox.Item id={entry.id} key={entry.id} textValue={entry.name ?? ''}>
                            <ChannelIconBox color={entry.color} icon={entry.icon} size="inline" />
                            <Label>{entry.name}</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </InlineSelect.Popover>
        </InlineSelect>
    );
}
