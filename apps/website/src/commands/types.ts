import type { Agent, Chat, Project } from '@haus/api';
import type { IconSvgElement } from '@hugeicons/react';

export type AppCommandIcon =
    | IconSvgElement
    | { kind: 'channel' }
    | {
          color: string | null;
          icon: string | null;
          kind: 'project';
      }
    | {
          agentId: string | null;
          fallbackLabel: string;
          kind: 'agent-avatar';
      };

export interface AppCommand {
    disabledReason?: string | null;
    icon: AppCommandIcon;
    id: string;
    keywords?: readonly string[];
    opensPage?: boolean;
    run: () => void | Promise<void>;
    shortcut?: string;
    subtitle?: string;
    title: string;
}

export interface AppCommandGroup {
    commands: readonly AppCommand[];
    id: string;
    title: string;
}

export interface CommandContext {
    agents: Agent[];
    chats: Chat[];
    devMode: boolean;
    navigate: (path: string) => void;
    openAgentProfile: (agentId: string) => void;
    pathname: string;
    projects: readonly Project[];
    role: 'admin' | 'member' | 'owner';
    serverSlug: string;
    setDevMode: (enabled: boolean) => void;
    viewerUserId: string | undefined;
}

export function getCommandSearchText(command: AppCommand) {
    return [command.title, command.subtitle, ...(command.keywords ?? [])]
        .filter(Boolean)
        .join('\n');
}

export function filterCommandGroups(groups: readonly AppCommandGroup[]) {
    return groups
        .map((group) => ({
            ...group,
            commands: group.commands.filter(Boolean),
        }))
        .filter((group) => group.commands.length > 0);
}
