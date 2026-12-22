import type { ServerMember } from '@haus/api/membership';
import { ProfileFact } from '../../../components/ui/profile-facts.tsx';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { RecordHeader } from '../../settings/layout/record-header.tsx';
import { SettingsPageColumn } from '../../settings/layout/settings-page-column.tsx';
import { CreatedAgents } from './created-agents.tsx';
import { HumanIdentity } from './human-identity.tsx';

export function HumanProfile({
    error,
    member,
    server,
    userId,
    viewerUserId,
}: {
    error?: string;
    member: ServerMember | undefined;
    server: ServerDetail;
    userId: string;
    viewerUserId: string;
}) {
    return (
        <SettingsPageColumn>
            {member ? (
                <HumanIdentity
                    isSelf={member.userId === viewerUserId}
                    member={member}
                    serverId={server.id}
                />
            ) : (
                <div aria-busy={!error}>
                    <RecordHeader
                        facts={['Role', 'Email', 'Joined'].map((label) => (
                            <ProfileFact key={label} label={label} value={'\u00a0'} />
                        ))}
                        icon={<div aria-hidden="true" className="size-12 shrink-0" />}
                        meta={'\u00a0'}
                        title="Profile"
                    >
                        {error ? (
                            <p className="text-danger text-sm" role="alert">
                                {error}
                            </p>
                        ) : null}
                    </RecordHeader>
                </div>
            )}
            <CreatedAgents serverId={server.id} userId={userId} />
        </SettingsPageColumn>
    );
}
