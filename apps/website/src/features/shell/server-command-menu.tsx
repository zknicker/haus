import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { buildClaimCommandGroup } from '../../commands/claim-commands.ts';
import { buildCommandGroups } from '../../commands/server-commands.ts';
import { buildThemeCommandGroup } from '../../commands/theme-commands.ts';
import { useDevMode } from '../../components/dev-mode-provider.tsx';
import { useTheme } from '../../components/theme-provider.tsx';
import { useOpenCaptain } from '../../hooks/agents/use-open-captain.ts';
import { useFocusedPathname } from '../../hooks/desktop-panes/use-focused-pane.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { useChats } from '../../hooks/servers/use-chats.ts';
import { useServer } from '../../hooks/servers/use-server.ts';
import { useColorThemeDefinition } from '../../hooks/shell/use-color-theme.ts';
import { useCustomThemes } from '../../hooks/shell/use-custom-themes.ts';
import type { ServerSummary } from '../../lib/haus-server.tsx';
import { activeProjects } from '../../lib/project-homes.ts';
import { setShowClaimsInChat, useShowClaimsInChat } from '../claims/show-claims-in-chat.ts';
import { serverChatMessageRoute, serverSearchRoute, taskRoute } from '../servers/server-routes.ts';
import { CommandMenuMessageResults } from './command-menu-messages.tsx';
import { CommandMenuTasks } from './command-menu-tasks.tsx';
import { type AgentAvatarLookup, CommandMenuShell } from './command-menu.tsx';

export function CommandMenu({ server }: { server: ServerSummary }) {
    const pathname = useFocusedPathname();
    const navigateRoute = useNavigate();
    const { devMode, setDevMode } = useDevMode();
    const { forcedTheme, setTheme } = useTheme();
    const modeLocked = forcedTheme !== null;
    const { scene } = useColorThemeDefinition();
    const customThemes = useCustomThemes();
    const showClaimsInChat = useShowClaimsInChat();
    const openAgentProfile = useOpenCaptain();
    const agents = useAgents(server.id);
    const chats = useChats(server.id);
    const projects = useProjects(server.id);
    const viewerUserId = useServer(server.slug).data?.viewerUserId;
    const agentItems = React.useMemo(() => agents.data ?? [], [agents.data]);
    const chatItems = React.useMemo(() => chats.data ?? [], [chats.data]);
    const projectItems = React.useMemo(() => activeProjects(projects.data ?? []), [projects.data]);
    const navigate = React.useCallback(
        (path: string) => {
            void navigateRoute(path);
        },
        [navigateRoute]
    );
    const commandGroups = React.useMemo(
        () => [
            ...buildCommandGroups({
                agents: agentItems,
                chats: chatItems,
                devMode,
                navigate,
                openAgentProfile,
                pathname,
                projects: projectItems,
                role: server.role,
                serverSlug: server.slug,
                setDevMode,
                viewerUserId,
            }),
            buildClaimCommandGroup({ setShowClaimsInChat, showClaimsInChat }),
            buildThemeCommandGroup({ customThemes, modeLocked, scene, setTheme }),
        ],
        [
            agentItems,
            chatItems,
            customThemes,
            devMode,
            modeLocked,
            navigate,
            openAgentProfile,
            pathname,
            projectItems,
            scene,
            server,
            setDevMode,
            setTheme,
            showClaimsInChat,
            viewerUserId,
        ]
    );
    const lookupAgentAvatarUrl = React.useMemo<AgentAvatarLookup>(() => {
        const avatarById = new Map(agentItems.map((agent) => [agent.id, agent.avatarUrl]));

        return (agentId) => (agentId ? (avatarById.get(agentId) ?? null) : null);
    }, [agentItems]);

    return (
        <CommandMenuShell commandGroups={commandGroups} lookupAgentAvatarUrl={lookupAgentAvatarUrl}>
            <CommandMenuTasks
                onOpenTask={(task) => navigate(taskRoute(server.slug, task.shortId))}
                serverId={server.id}
            />
            <CommandMenuMessageResults
                onOpenResult={(result) =>
                    navigate(serverChatMessageRoute(server.slug, result.chatId, result.id))
                }
                onSeeAll={(query) => navigate(serverSearchRoute(server.slug, query))}
                serverId={server.id}
            />
        </CommandMenuShell>
    );
}
