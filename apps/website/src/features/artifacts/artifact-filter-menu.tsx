import type { ArtifactCreator } from '@haus/api';
import { Description, Dropdown, Label } from '@heroui/react';
import { Cancel01Icon, File02Icon, FilterIcon, UserIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { HeaderMenuButton } from '../page-header/header-menu-button.tsx';
import { ArtifactCreatorOptions, useCreatorLabel } from './artifact-creator-menu.tsx';
import { ArtifactKindOptions, kindTitles } from './artifact-kind-menu.tsx';
import type { ArtifactKindFilter } from './library-params.ts';

/**
 * The header's Filter button: File type and Created by as submenus, each
 * naming its current value, and Clear filters once one is set. Quiet until a
 * filter is on, when it counts them.
 */
export function ArtifactFilterMenu({
    creator,
    kind,
    onClearFilters,
    onCreatorChange,
    onKindChange,
    serverId,
}: {
    creator: ArtifactCreator | null;
    kind: ArtifactKindFilter;
    onClearFilters: () => void;
    onCreatorChange: (creator: ArtifactCreator | null) => void;
    onKindChange: (kind: ArtifactKindFilter) => void;
    serverId: string;
}) {
    const creatorLabel = useCreatorLabel(serverId, creator);
    const active = activeFilterCount(kind, creator);
    return (
        <HeaderMenuButton count={active} icon={FilterIcon} label="Filter">
            <Dropdown.Menu
                aria-label="Filter"
                onAction={(key) => {
                    if (key === 'clear') {
                        onClearFilters();
                    }
                }}
            >
                <Dropdown.SubmenuTrigger>
                    <Dropdown.Item id="kind" textValue="File type">
                        <Icon aria-hidden="true" icon={File02Icon} size={16} />
                        <Label>File type</Label>
                        <Description>{kindTitles[kind]}</Description>
                        <Dropdown.SubmenuIndicator />
                    </Dropdown.Item>
                    <Dropdown.Popover>
                        <ArtifactKindOptions kind={kind} onKindChange={onKindChange} />
                    </Dropdown.Popover>
                </Dropdown.SubmenuTrigger>
                <Dropdown.SubmenuTrigger>
                    <Dropdown.Item id="creator" textValue="Created by">
                        <Icon aria-hidden="true" icon={UserIcon} size={16} />
                        <Label>Created by</Label>
                        <Description>{creatorLabel}</Description>
                        <Dropdown.SubmenuIndicator />
                    </Dropdown.Item>
                    <Dropdown.Popover>
                        <ArtifactCreatorOptions
                            creator={creator}
                            onCreatorChange={onCreatorChange}
                            serverId={serverId}
                        />
                    </Dropdown.Popover>
                </Dropdown.SubmenuTrigger>
                {active > 0 ? (
                    <Dropdown.Item id="clear" textValue="Clear filters">
                        <Icon aria-hidden="true" icon={Cancel01Icon} size={16} />
                        <Label>Clear filters</Label>
                    </Dropdown.Item>
                ) : null}
            </Dropdown.Menu>
        </HeaderMenuButton>
    );
}

/** How many of the band's file filters are narrowing the folder. */
export function activeFilterCount(kind: ArtifactKindFilter, creator: ArtifactCreator | null) {
    return (kind === 'all' ? 0 : 1) + (creator === null ? 0 : 1);
}
