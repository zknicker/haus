import type { ServerMember } from '@haus/api/membership';
import { Chip } from '@heroui/react';
import { ShieldUserIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { ProfileFact } from '../../../components/ui/profile-facts.tsx';
import { useHumanAvatar } from '../../../hooks/members/use-avatar-set.ts';
import { useHumanIdentity } from '../../../hooks/members/use-human-identity.ts';
import { AvatarPicker } from '../../avatars/avatar-picker.tsx';
import { humanDisplayName, humanHandle } from '../../servers/human-identity.ts';
import { RecordHeader, recordMarkSize } from '../../settings/layout/record-header.tsx';
import { ProfileEdit } from '../profile-edit.tsx';

export function HumanIdentity({
    isSelf,
    member,
    serverId,
}: {
    isSelf: boolean;
    member: ServerMember;
    serverId: string;
}) {
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const name = humanDisplayName(member);
    const handle = humanHandle(member);
    const { setAvatar } = useHumanAvatar(serverId, member.userId);
    const { save } = useHumanIdentity(serverId, member.userId);

    return (
        <RecordHeader
            action={
                isSelf ? (
                    <ProfileEdit
                        description={member.description ?? ''}
                        descriptionMaxLength={500}
                        displayName={member.displayName ?? name}
                        draftKey={`server:${serverId}:member:${member.userId}:editProfile`}
                        entityLabel="Your profile"
                        namePlaceholder="Your name"
                        onSave={save}
                    />
                ) : null
            }
            facts={
                <>
                    <ProfileFact
                        label="Role"
                        value={
                            <Chip
                                color={member.role === 'member' ? 'default' : 'accent'}
                                variant="soft"
                            >
                                <Icon className="size-4 shrink-0" icon={ShieldUserIcon} />
                                <Chip.Label className="capitalize">{member.role}</Chip.Label>
                            </Chip>
                        }
                    />
                    <ProfileFact label="Email" value={member.email ?? 'Unavailable'} />
                    <ProfileFact
                        className="tabular-nums"
                        label="Joined"
                        value={new Date(member.joinedAt).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                        })}
                    />
                </>
            }
            icon={
                isSelf ? (
                    <AvatarPicker
                        isFlush
                        label="profile photo"
                        name={name}
                        onError={setAvatarError}
                        onSelect={({ base64, mediaType }) =>
                            setAvatar({ bytesBase64: base64, mediaType })
                        }
                        size={recordMarkSize}
                        src={member.avatarUrl}
                    />
                ) : (
                    <EntityAvatar name={name} size={recordMarkSize} src={member.avatarUrl} />
                )
            }
            meta={
                <>
                    {handle ?? member.userId}
                    {isSelf ? ' (you)' : ''}
                    {member.description ? ` · ${member.description}` : null}
                </>
            }
            title={name}
        >
            {avatarError ? <p className="text-danger text-sm">{avatarError}</p> : null}
        </RecordHeader>
    );
}
