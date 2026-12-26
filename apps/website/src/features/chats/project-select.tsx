import type { Project } from '@haus/api';
import { Autocomplete, type Key, Label, ListBox, SearchField, Separator } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ProjectIconBox } from '../../components/chats/project-icon-box.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { activeProjects, matchesProjectSearch } from '../../lib/project-homes.ts';
import { ProjectCreateDialog } from './project-create-dialog.tsx';

const newProjectKey = 'new-project';

export function ProjectSelect({
    'aria-label': ariaLabel,
    children,
    className,
    except,
    fullWidth,
    isDisabled,
    onSelect,
    placeholder = 'Select a project',
    serverId,
    value,
}: {
    'aria-label'?: string;
    children?: React.ReactNode;
    className?: string;
    except?: string;
    fullWidth?: boolean;
    isDisabled?: boolean;
    onSelect: (projectId: string) => void;
    placeholder?: string;
    serverId: string;
    value: string | null;
}) {
    const picker = useProjectPicker({ except, onSelect, serverId, value });

    return (
        <>
            <Autocomplete
                aria-label={ariaLabel}
                className={className}
                fullWidth={fullWidth}
                isDisabled={isDisabled}
                onChange={picker.onChange}
                placeholder={placeholder}
                value={value}
                variant="secondary"
            >
                {children}
                <Autocomplete.Trigger>
                    <Autocomplete.Value>
                        {({ defaultChildren }) =>
                            picker.selected ? (
                                <ProjectValue project={picker.selected} />
                            ) : (
                                defaultChildren
                            )
                        }
                    </Autocomplete.Value>
                    <Autocomplete.Indicator />
                </Autocomplete.Trigger>
                <Autocomplete.Popover>
                    <ProjectSearchList projects={picker.projects} />
                </Autocomplete.Popover>
            </Autocomplete>
            {picker.dialog}
        </>
    );
}

export function useProjectPicker({
    except,
    onSelect,
    serverId,
    value,
}: {
    except?: string;
    onSelect: (projectId: string) => void;
    serverId: string;
    value: string | null;
}) {
    const active = activeProjects(useProjects(serverId).data ?? noProjects);
    const [creating, setCreating] = React.useState(false);

    return {
        dialog: (
            <ProjectCreateDialog
                onClose={() => setCreating(false)}
                onCreated={onSelect}
                open={creating}
                serverId={serverId}
            />
        ),
        onChange: (key: Key | null) => {
            if (key === newProjectKey) {
                setCreating(true);
            } else if (typeof key === 'string' && key !== value) {
                onSelect(key);
            }
        },
        projects: active.filter((project) => project.id !== except),
        selected: active.find((project) => project.id === value) ?? null,
    };
}

export function ProjectValue({
    project: { color, icon, name },
}: {
    project: Pick<Project, 'color' | 'icon' | 'name'>;
}) {
    return (
        <span className="inline-flex max-w-full min-w-0 items-center gap-2 align-middle">
            <ProjectIconBox color={color} icon={icon} size="inline" />
            <span className="truncate">{name}</span>
        </span>
    );
}

export function ProjectSearchList({ projects }: { projects: readonly Project[] }) {
    return (
        <Autocomplete.Filter
            filter={(textValue, input, node) =>
                node.key === newProjectKey || matchesProjectSearch(textValue, input)
            }
        >
            <SearchField
                aria-label="Search projects"
                autoFocus
                name="project-search"
                variant="secondary"
            >
                <SearchField.Group>
                    <SearchField.SearchIcon />
                    <SearchField.Input placeholder="Search projects" />
                    <SearchField.ClearButton />
                </SearchField.Group>
            </SearchField>
            <ListBox>
                {projects.length > 0 ? (
                    <>
                        <ListBox.Section>
                            {projects.map(({ color, icon, id, name }) => (
                                <ListBox.Item id={id} key={id} textValue={name}>
                                    <ProjectIconBox color={color} icon={icon} size="inline" />
                                    <Label>{name}</Label>
                                    <ListBox.ItemIndicator />
                                </ListBox.Item>
                            ))}
                        </ListBox.Section>
                        <Separator />
                    </>
                ) : null}
                <ListBox.Section>
                    <ListBox.Item id={newProjectKey} textValue="New project">
                        <span className="text-muted flex size-5 shrink-0 items-center justify-center">
                            <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                        </span>
                        <Label>New project</Label>
                    </ListBox.Item>
                </ListBox.Section>
            </ListBox>
        </Autocomplete.Filter>
    );
}

const noProjects: readonly Project[] = [];
