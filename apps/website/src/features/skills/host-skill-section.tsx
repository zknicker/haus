import { ItemCard } from '@heroui-pro/react';
import { type ReactNode, useState } from 'react';
import {
    SettingsCardGrid,
    SettingsCardGridMore,
    SettingsGridCard,
} from '../settings/layout/settings-card-grid.tsx';
import type { HostSkill, HostSkillSection as Section } from './host-skill-catalog.ts';
import { SkillMark } from './skill-mark.tsx';
import { formatSkillName } from './skill-name-format.ts';

const collapsedCount = 6;

/** One section of installed skills, collapsed to its first rows until asked. */
export function HostSkillSection({
    action,
    isFiltered,
    onSelect,
    section,
    status,
}: {
    /** The page's search, carried by the first section's header. */
    action?: ReactNode;
    isFiltered: boolean;
    onSelect: (entry: HostSkill) => void;
    section: Section;
    /** Replaces the grid, such as when a search matches nothing. */
    status?: ReactNode;
}) {
    const [expanded, setExpanded] = useState(false);
    const visible =
        expanded || isFiltered ? section.skills : section.skills.slice(0, collapsedCount);
    const hiddenNames = section.skills
        .slice(visible.length)
        .map((entry) => formatSkillName(entry.skill.name));

    return (
        <SettingsCardGrid
            action={action}
            count={section.skills.length}
            status={status}
            footer={
                <SettingsCardGridMore hiddenNames={hiddenNames} onPress={() => setExpanded(true)} />
            }
            title={section.title}
        >
            {visible.map((entry) => (
                <SettingsGridCard key={entry.skill.id} onPress={() => onSelect(entry)}>
                    <ItemCard.Icon>
                        <SkillMark name={entry.skill.name} />
                    </ItemCard.Icon>
                    <ItemCard.Content>
                        <ItemCard.Title>{formatSkillName(entry.skill.name)}</ItemCard.Title>
                        {/* `max-w-full` because the stock description is
                            `width:fit-content`, which a long nowrap line grows
                            past its column instead of ellipsizing. */}
                        <ItemCard.Description className="max-w-full">
                            {entry.skill.description}
                        </ItemCard.Description>
                    </ItemCard.Content>
                </SettingsGridCard>
            ))}
        </SettingsCardGrid>
    );
}
