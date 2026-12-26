import {
    Autocomplete,
    EmptyState,
    Header,
    type Key,
    Label,
    ListBox,
    SearchField,
    Tag,
    TagGroup,
    useFilter,
} from '@heroui/react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import type { ChannelPeople, ChannelPerson } from './use-channel-people.ts';

export function ChannelMemberPicker({
    choices,
    isDisabled,
    onChange,
    selected,
}: {
    choices: ChannelPeople;
    isDisabled: boolean;
    onChange: (ids: readonly string[]) => void;
    selected: readonly string[];
}) {
    const { contains } = useFilter({ sensitivity: 'base' });
    const chosen = [...choices.captains, ...choices.people].filter(({ id }) =>
        selected.includes(id)
    );

    return (
        <Autocomplete
            fullWidth
            isDisabled={isDisabled}
            onChange={(keys: Key | Key[] | null) =>
                onChange((Array.isArray(keys) ? keys : keys === null ? [] : [keys]).map(String))
            }
            placeholder="Add Captains and people"
            selectionMode="multiple"
            value={[...selected]}
            variant="secondary"
        >
            <Label>Members</Label>
            <Autocomplete.Trigger>
                <Autocomplete.Value>
                    {({ defaultChildren, isPlaceholder }) =>
                        isPlaceholder || chosen.length === 0 ? (
                            defaultChildren
                        ) : (
                            <TagGroup
                                aria-label="Members"
                                onRemove={(keys) =>
                                    onChange(selected.filter((id) => !keys.has(id)))
                                }
                                size="sm"
                            >
                                <TagGroup.List>
                                    {chosen.map(({ id, name }) => (
                                        <Tag id={id} key={id} textValue={name}>
                                            {name}
                                        </Tag>
                                    ))}
                                </TagGroup.List>
                            </TagGroup>
                        )
                    }
                </Autocomplete.Value>
                <Autocomplete.Indicator />
            </Autocomplete.Trigger>
            <Autocomplete.Popover>
                <Autocomplete.Filter filter={contains}>
                    <SearchField
                        aria-label="Search Captains and people"
                        autoFocus
                        variant="secondary"
                    >
                        <SearchField.Group>
                            <SearchField.SearchIcon />
                            <SearchField.Input placeholder="Search Captains and people" />
                            <SearchField.ClearButton />
                        </SearchField.Group>
                    </SearchField>
                    <ListBox renderEmptyState={() => <EmptyState>No one matches.</EmptyState>}>
                        {peopleSection('Captains', choices.captains)}
                        {peopleSection('People', choices.people)}
                    </ListBox>
                </Autocomplete.Filter>
            </Autocomplete.Popover>
        </Autocomplete>
    );
}

function peopleSection(title: string, people: readonly ChannelPerson[]) {
    return people.length > 0 ? (
        <ListBox.Section>
            <Header>{title}</Header>
            {people.map(({ avatarUrl, id, name }) => (
                <ListBox.Item id={id} key={id} textValue={name}>
                    <EntityAvatar name={name} size="sm" src={avatarUrl} />
                    <Label>{name}</Label>
                    <ListBox.ItemIndicator />
                </ListBox.Item>
            ))}
        </ListBox.Section>
    ) : null;
}
