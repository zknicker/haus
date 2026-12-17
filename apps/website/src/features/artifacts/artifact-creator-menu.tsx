import type { ArtifactCreator } from '@haus/api';
import { Dropdown, Label, Separator } from '@heroui/react';
import { UserGroupIcon } from '@hugeicons-pro/core-stroke-rounded';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useArtifactCreators } from '../../hooks/artifacts/use-artifact-creators.ts';
import { artifactCreatorOptions, creatorKey } from './artifact-creators.ts';
import { useArtifactCreatorDirectory } from './use-artifact-creator-directory.ts';

const anyoneKey = 'anyone';

interface CreatorFilterProps {
    creator: ArtifactCreator | null;
    onCreatorChange: (creator: ArtifactCreator | null) => void;
    serverId: string;
}

export function useCreatorLabel(serverId: string, creator: ArtifactCreator | null) {
    const directory = useArtifactCreatorDirectory(serverId);
    return creator ? directory.name(creator) : 'Anyone';
}

export function ArtifactCreatorOptions({ creator, onCreatorChange, serverId }: CreatorFilterProps) {
    const creators = useArtifactCreators(serverId);
    const directory = useArtifactCreatorDirectory(serverId);
    const options = artifactCreatorOptions(creators.data?.creators ?? [], directory, creator);
    const selectedKey = creator ? creatorKey(creator) : anyoneKey;

    return (
        <Dropdown.Menu
            aria-label="Created by"
            disallowEmptySelection
            onSelectionChange={(keys) => {
                const [key] = keys === 'all' ? [] : [...keys];
                if (key === anyoneKey) {
                    onCreatorChange(null);
                    return;
                }
                const next = options.find((option) => option.key === key);
                if (next) {
                    onCreatorChange(next.creator);
                }
            }}
            selectedKeys={new Set([selectedKey])}
            selectionMode="single"
        >
            <Dropdown.Item id={anyoneKey} textValue="Anyone">
                <Icon icon={UserGroupIcon} size={16} />
                <Label>Anyone</Label>
                <Dropdown.ItemIndicator />
            </Dropdown.Item>
            {options.length > 0 ? <Separator /> : null}
            {options.map((option) => {
                const avatar = directory.avatar(option.creator);
                return (
                    <Dropdown.Item id={option.key} key={option.key} textValue={option.label}>
                        <EntityAvatar name={avatar.name} size={16} src={avatar.src} />
                        <Label>{option.label}</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                );
            })}
        </Dropdown.Menu>
    );
}
