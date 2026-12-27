import type { Agent } from '@haus/api';
import { Button } from '@heroui/react';
import * as React from 'react';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { CaptainAvatarEditor } from '../../members/agent-profile/captain-avatar-editor.tsx';
import { openCaptainProfile } from '../../members/agent-profile/captain-profile-store.ts';

export function CaptainHeader({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    return (
        <div className="flex min-w-0 flex-col gap-2 px-2">
            <div className="flex min-w-0 items-center gap-1">
                <CaptainAvatarEditor
                    agent={agent}
                    canEdit={server.role === 'owner' || server.role === 'admin'}
                    onError={setAvatarError}
                    server={server}
                    size={32}
                />
                <h2 aria-label={agent.displayName} className="flex min-w-0">
                    <Button
                        aria-label={`Open ${agent.displayName}’s profile`}
                        className="max-w-full"
                        onPress={() => openCaptainProfile(agent.id)}
                        size="sm"
                        variant="ghost"
                    >
                        <span className="truncate font-semibold">{agent.displayName}</span>
                        <span className="text-muted truncate font-normal">@{agent.handle}</span>
                    </Button>
                </h2>
            </div>
            {avatarError ? <p className="text-danger text-sm">{avatarError}</p> : null}
        </div>
    );
}
