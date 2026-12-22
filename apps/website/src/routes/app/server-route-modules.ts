import { loadedModule } from '../../lib/loaded-module.ts';
import type { AppSection } from './server-route-state.ts';

export const serverRouteShells = loadedModule(() => import('./server-route-shells.tsx'));

export const serverRouteModules = {
    activity: loadedModule(() => import('./activity-page-content.tsx')),
    agent: loadedModule(
        () => import('../../features/members/agent-profile/agent-profile-content.tsx')
    ),
    artifacts: loadedModule(() => import('../../features/artifacts/drive-workspace.tsx')),
    captainProfile: loadedModule(
        () => import('../../features/members/agent-profile/captain-profile-modal.tsx')
    ),
    chat: loadedModule(() => import('../../features/servers/chat/chat-view.tsx')),
    files: loadedModule(() => import('./desktop-tab-pages.tsx')),
    inbox: loadedModule(() => import('../../features/decisions/decisions-inbox.tsx')),
    issue: loadedModule(() => import('../../features/issues/issue-page.tsx')),
    issues: loadedModule(() => import('../../features/issues/issues-page.tsx')),
    pullRequest: loadedModule(() => import('../../features/pull-requests/pull-request-page.tsx')),
    settingsSection: loadedModule(() => import('./settings-route.tsx')),
    task: loadedModule(() => import('../../features/tasks/task-page.tsx')),
    tasks: loadedModule(() => import('../../features/tasks/tasks-page.tsx')),
    workspaceArtifact: loadedModule(() => import('./artifact-page-route.tsx')),
};

const routeModulesBySection: Record<AppSection, readonly { preload: () => void }[]> = {
    activity: [serverRouteModules.activity],
    agent: [serverRouteModules.agent],
    artifacts: [serverRouteModules.artifacts],
    chat: [serverRouteModules.chat],
    issues: [serverRouteModules.issues, serverRouteModules.issue],
    search: [],
    settings: [serverRouteModules.settingsSection],
    tasks: [serverRouteModules.tasks, serverRouteModules.task, serverRouteModules.pullRequest],
};

export function preloadServerSection(section: AppSection) {
    for (const module of routeModulesBySection[section]) {
        module.preload();
    }
}

export function preloadServerRoutes() {
    for (const module of Object.values(serverRouteModules)) {
        module.preload();
    }
}
