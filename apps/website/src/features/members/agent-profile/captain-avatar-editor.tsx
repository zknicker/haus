import type { Agent } from '@haus/api';
import * as React from 'react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { useAgentAvatar } from '../../../hooks/members/use-agent-avatar.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { AvatarPicker } from '../../avatars/avatar-picker.tsx';
import { AgentAvatarGenerator } from './agent-avatar-generator.tsx';

export function CaptainAvatarEditor({
    agent,
    canEdit,
    onError,
    server,
    size,
}: {
    agent: Agent;
    canEdit: boolean;
    onError: (message: string | null) => void;
    server: ServerDetail;
    size: number;
}) {
    const [generateOpen, setGenerateOpen] = React.useState(false);
    const setAvatar = useAgentAvatar(server.id, agent.id);
    if (!canEdit) {
        return <EntityAvatar name={agent.displayName} size={size} src={agent.avatarUrl} />;
    }
    return (
        <>
            <AvatarPicker
                generateUnavailableReason={
                    server.avatarGenerationAvailable ? undefined : 'Not configured on this Server.'
                }
                isDisabled={setAvatar.isPending}
                isFlush
                label="Captain photo"
                name={agent.displayName}
                onError={onError}
                onGenerate={() => setGenerateOpen(true)}
                onSelect={async (image) => {
                    await setAvatar.mutateAsync({
                        bytesBase64: image.base64,
                        mediaType: image.mediaType,
                        serverId: server.id,
                        target: { agentId: agent.id, kind: 'agent' },
                    });
                }}
                size={size}
                src={agent.avatarUrl}
            />
            {server.avatarGenerationAvailable ? (
                <AgentAvatarGenerator
                    agentId={agent.id}
                    currentAvatarUrl={agent.avatarUrl}
                    key={agent.id}
                    name={agent.displayName}
                    onOpenChange={setGenerateOpen}
                    open={generateOpen}
                    serverId={server.id}
                />
            ) : null}
        </>
    );
}
