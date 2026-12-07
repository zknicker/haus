import type { Agent } from '@haus/api';
import { Button, Dropdown, Label, Tooltip } from '@heroui/react';
import { MoreHorizontalIcon, UserIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { AgentActionsMenu } from '../../members/agent-profile/agent-actions-menu.tsx';
import { canRunAgentActions } from '../../members/agent-profile/agent-actions-model.ts';
import { CaptainAvatarEditor } from '../../members/agent-profile/captain-avatar-editor.tsx';
import { openCaptainProfile } from '../../members/agent-profile/captain-profile-store.ts';
import { serverRoute } from '../../servers/server-routes.ts';

const avatarSize = 32;

export function CaptainHeader({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const navigate = useNavigate();
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const canEdit = server.role === 'owner' || server.role === 'admin';
    const openProfile = () => openCaptainProfile(agent.id);

    return (
        <div className="flex min-w-0 flex-col gap-2 px-2">
            <div className="flex min-w-0 items-center gap-2.5">
                <CaptainAvatarEditor
                    agent={agent}
                    canEdit={canEdit}
                    onError={setAvatarError}
                    server={server}
                    size={avatarSize}
                />
                <h2 className="flex min-w-0 flex-1 items-baseline gap-1.5">
                    <span className="text-foreground truncate font-semibold">
                        {agent.displayName}
                    </span>
                    <span className="text-muted truncate text-sm font-normal">@{agent.handle}</span>
                </h2>
                {canRunAgentActions(server.role) ? (
                    <AgentActionsMenu
                        agent={agent}
                        onDeleted={() => navigate(serverRoute(server.slug), { replace: true })}
                        onOpenProfile={openProfile}
                        server={server}
                        variant="ghost"
                    />
                ) : (
                    <CaptainProfileMenu onOpenProfile={openProfile} />
                )}
            </div>
            {avatarError ? <p className="text-danger text-sm">{avatarError}</p> : null}
        </div>
    );
}

function CaptainProfileMenu({ onOpenProfile }: { onOpenProfile: () => void }) {
    return (
        <Dropdown>
            <Tooltip>
                <Button aria-label="Actions" isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                </Button>
                <Tooltip.Content>Actions</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label="Actions">
                    <Dropdown.Item id="profile" onAction={onOpenProfile} textValue="Profile">
                        <Icon aria-hidden="true" icon={UserIcon} size={16} />
                        <Label>Profile</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
