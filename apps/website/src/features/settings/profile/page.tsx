import type { ServerMember } from '@haus/api/membership';
import { participantHandleSchema, suggestParticipantHandle } from '@haus/api/participant-handle';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Input, Separator, TextField } from '@heroui/react';
import * as React from 'react';
import { useHumanAvatar } from '../../../hooks/members/use-avatar-set.ts';
import { useHumanIdentity } from '../../../hooks/members/use-human-identity.ts';
import { useMembers } from '../../../hooks/servers/use-members.ts';
import { useSavedField } from '../../../hooks/use-saved-field.ts';
import { useSignOut } from '../../auth/use-sign-out.ts';
import { AvatarPicker } from '../../avatars/avatar-picker.tsx';
import { humanDisplayName } from '../../servers/human-identity.ts';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';
import {
    displayNameDescription,
    handleDescription,
    photoDescription,
    ProfileIdentityPending,
} from './profile-identity-pending.tsx';
import { TimezoneRow } from './timezone-row.tsx';

export function ProfileSettings({ serverId }: { serverId: string }) {
    const directory = useMembers(serverId);
    const viewer = directory.data?.members.find(
        (member) => member.userId === directory.data.viewerUserId
    );

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Profile" />
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Identity</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                {viewer ? (
                    <ProfileIdentity key={viewer.userId} serverId={serverId} viewer={viewer} />
                ) : (
                    <ProfileIdentityPending
                        error={
                            directory.error?.message ??
                            (directory.data ? 'Your profile is unavailable.' : undefined)
                        }
                    />
                )}
            </ItemCardGroup>
            <AccountSection />
        </SettingsPageColumn>
    );
}

function ProfileIdentity({ serverId, viewer }: { serverId: string; viewer: ServerMember }) {
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const [suggestedHandle] = React.useState(() =>
        suggestParticipantHandle(viewer.displayName, viewer.email?.split('@')[0])
    );
    const { setAvatar } = useHumanAvatar(serverId, viewer.userId);
    const { save } = useHumanIdentity(serverId, viewer.userId);
    const description = viewer.description ?? '';
    const draftKey = `server:${serverId}:member:${viewer.userId}`;
    const displayName = useSavedField({
        draftKey: `${draftKey}:displayName`,
        save: (next) => save({ description, displayName: next }),
        saved: viewer.displayName ?? '',
    });
    const shownName = displayName.value.trim() || viewer.displayName;
    const handle = useSavedField({
        draftKey: `${draftKey}:handle`,
        invalid: handleIssue,
        save: async (next) => {
            if (shownName) {
                await save({
                    description,
                    displayName: shownName,
                    handle: participantHandleSchema.parse(next),
                });
            }
        },
        saved: viewer.handle ?? '',
        suggested: suggestedHandle,
    });

    return (
        <ItemCardGroup>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Photo</ItemCard.Title>
                    <ItemCard.Description className="whitespace-normal">
                        {photoDescription}
                    </ItemCard.Description>
                    <SettingsRowError>{avatarError}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action className="pe-2">
                    <AvatarPicker
                        label="profile photo"
                        name={humanDisplayName(viewer)}
                        onError={setAvatarError}
                        onSelect={({ base64, mediaType }) =>
                            setAvatar({ bytesBase64: base64, mediaType })
                        }
                        src={viewer.avatarUrl}
                    />
                </ItemCard.Action>
            </ItemCard>
            <Separator />
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Display name</ItemCard.Title>
                    <ItemCard.Description className="whitespace-normal">
                        {displayNameDescription}
                    </ItemCard.Description>
                    <SettingsRowError>{displayName.error}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <TextField
                        {...displayName.field}
                        aria-label="Display name"
                        isRequired
                        maxLength={80}
                    >
                        <Input {...displayName.input} placeholder="Your name" />
                    </TextField>
                </ItemCard.Action>
            </ItemCard>
            <Separator />
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Handle</ItemCard.Title>
                    <ItemCard.Description className="whitespace-normal">
                        {handleDescription}
                    </ItemCard.Description>
                    <SettingsRowError>{handle.error}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <TextField {...handle.field} aria-label="Handle" isRequired maxLength={31}>
                        <Input {...handle.input} placeholder="your-handle" />
                    </TextField>
                </ItemCard.Action>
            </ItemCard>
            <TimezoneRow serverId={serverId} timezone={viewer.timezone} userId={viewer.userId} />
        </ItemCardGroup>
    );
}

function handleIssue(typed: string) {
    const parsed = participantHandleSchema.safeParse(typed);
    return typed ? parsed.error?.issues[0]?.message : null;
}

function AccountSection() {
    return <SignOutSection />;
}

function SignOutSection() {
    const signOut = useSignOut();

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Account</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>This device</ItemCard.Title>
                        <ItemCard.Description>Your chats stay on the Server.</ItemCard.Description>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <Button onPress={signOut} size="sm" variant="danger-soft">
                            Sign out
                        </Button>
                    </ItemCard.Action>
                </ItemCard>
            </ItemCardGroup>
        </ItemCardGroup>
    );
}
