import type { AgentSkillImportRecord, AgentSkillMetadata, ImportableSkill } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import * as React from 'react';
import { PickerPopover } from '../../agents/picker-popover.tsx';
import { SkillMark } from '../../skills/skill-mark.tsx';
import { formatSkillName } from '../../skills/skill-name-format.ts';

export function SkillList({
    addableSkills,
    canEdit,
    importError,
    importPending,
    imports,
    onImport,
    onSelectSkill,
    skills,
    skillSources,
}: {
    addableSkills: ImportableSkill[];
    canEdit: boolean;
    importError: string | null;
    importPending: boolean;
    imports: AgentSkillImportRecord[];
    onImport: (sourceId: string) => void;
    onSelectSkill: (skill: AgentSkillMetadata) => void;
    skills: AgentSkillMetadata[];
    skillSources: ImportableSkill[];
}) {
    return (
        <ItemCardGroup className="item-card-group--profile" variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>
                    Skills
                    <span className="text-muted ms-2 tabular-nums">{skills.length}</span>
                </ItemCardGroup.Title>
                {canEdit ? (
                    <PickerPopover
                        emptyText="Every available skill is already added."
                        isPending={importPending}
                        items={addableSkills.map((skill) => ({
                            id: skill.id,
                            name: formatSkillName(skill.name),
                        }))}
                        label="Add Skills"
                        onAdd={(skill) => onImport(skill.id)}
                        searchPlaceholder="Search skills..."
                    />
                ) : null}
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                {skills.length === 0 ? (
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Description>No skills yet.</ItemCard.Description>
                        </ItemCard.Content>
                    </ItemCard>
                ) : (
                    skills.map((skill, index) => (
                        <React.Fragment key={skill.name}>
                            {index > 0 ? <Separator /> : null}
                            <ItemCard>
                                <ItemCard.Icon>
                                    <SkillMark name={skill.name} />
                                </ItemCard.Icon>
                                <ItemCard.Content>
                                    <ItemCard.Title>
                                        {canEdit ? (
                                            <button
                                                className="focus-visible:ring-focus cursor-(--cursor-interactive) rounded-sm text-left outline-none hover:underline focus-visible:ring-2"
                                                onClick={() => onSelectSkill(skill)}
                                                type="button"
                                            >
                                                {formatSkillName(skill.name)}
                                            </button>
                                        ) : (
                                            formatSkillName(skill.name)
                                        )}
                                    </ItemCard.Title>
                                    <ItemCard.Description className="max-w-full">
                                        {skill.description}
                                    </ItemCard.Description>
                                </ItemCard.Content>
                            </ItemCard>
                        </React.Fragment>
                    ))
                )}
            </ItemCardGroup>
            {importError ? <p className="text-danger px-4 text-sm">{importError}</p> : null}
            {imports.map((record) => {
                const sourceName = skillSources.find(
                    (candidate) => candidate.id === record.sourceId
                )?.name;
                return (
                    <p
                        className={
                            record.status === 'failed'
                                ? 'text-danger px-4 text-sm'
                                : 'text-muted px-4 text-sm'
                        }
                        key={record.requestId}
                    >
                        {record.status === 'failed'
                            ? `${formatSkillName(sourceName ?? 'Skill')} import failed: ${record.error}`
                            : `Importing ${formatSkillName(sourceName ?? 'skill')}…`}
                    </p>
                );
            })}
        </ItemCardGroup>
    );
}
