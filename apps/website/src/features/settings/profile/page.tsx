import type { ServerMember } from '@haus/api/membership';
import { participantHandleSchema, suggestParticipantHandle } from '@haus/api/participant-handle';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Input, Separator, TextField } from '@heroui/react';
import * as React from 'react';
import { useHumanAvatar } from '../../../hooks/members/use-avatar-set.ts';
import { useHumanIdentity } from '../../../hooks/members/use-human-identity.ts';
import { useMembers } from '../../../hooks/servers/use-members.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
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
    const displayName = useFieldDraft(viewer.displayName ?? '');
    const [suggestedHandle] = React.useState(() =>
        suggestParticipantHandle(viewer.displayName, viewer.email?.split('@')[0])
    );
    const handle = useFieldDraft(viewer.handle ?? suggestedHandle);
    const { setAvatar } = useHumanAvatar(serverId, viewer.userId);
    const updateProfile = useHumanIdentity(serverId, viewer.userId);
    const description = viewer.description ?? '';

    const saveDisplayName = () => {
        const nextName = displayName.value.trim();

        if (!nextName || nextName === viewer.displayName) {
            displayName.revert();
            return;
        }

        void displayName.commit(() => updateProfile.save({ description, displayName: nextName }));
    };

    const saveHandle = () => {
        const parsed = participantHandleSchema.safeParse(handle.value);
        const nextDisplayName = displayName.value.trim() || viewer.displayName;

        if (!(parsed.success && nextDisplayName) || parsed.data === viewer.handle) {
            handle.revert();
            return;
        }

        void handle.commit(() =>
            updateProfile.save({
                description,
                displayName: nextDisplayName,
                handle: parsed.data,
            })
        );
    };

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
                    <SettingsRowError>{updateProfile.error?.message}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <TextField
                        aria-label="Display name"
                        isRequired
                        maxLength={80}
                        onBlur={saveDisplayName}
                        onChange={displayName.change}
                        value={displayName.value}
                    >
                        <Input placeholder="Your name" />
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
                    <SettingsRowError>{updateProfile.error?.message}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <TextField
                        aria-label="Handle"
                        isInvalid={
                            handle.value.length > 0 &&
                            !participantHandleSchema.safeParse(handle.value).success
                        }
                        isRequired
                        maxLength={31}
                        onBlur={saveHandle}
                        onChange={handle.change}
                        value={handle.value}
                    >
                        <Input placeholder="your-handle" />
                    </TextField>
                </ItemCard.Action>
            </ItemCard>
            <TimezoneRow serverId={serverId} timezone={viewer.timezone} userId={viewer.userId} />
        </ItemCardGroup>
    );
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
