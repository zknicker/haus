import { loadAgentProfileContent } from '../../features/members/agent-profile/agent-profile-module.ts';
import type { AppSection } from './server-route-state.ts';

export type ServerRouteShells = typeof import('./server-route-shells.tsx');
let loadedShells: ServerRouteShells | undefined;

export function registerServerRouteShells(shells: ServerRouteShells) {
    loadedShells = shells;
}

export function readServerRouteShells() {
    if (!loadedShells) {
        throw new Error('The Server layout must load before its destination frames.');
    }
    return loadedShells;
}

export function cachedRouteModule<TModule>(load: () => Promise<TModule>) {
    let pending: Promise<TModule> | undefined;

    return () => {
        pending ??= load().catch((error: unknown) => {
            pending = undefined;
            throw error;
        });
        return pending;
    };
}

export const serverRouteModules = {
    artifacts: cachedRouteModule(() => import('../../features/artifacts/drive-workspace.tsx')),
    activity: cachedRouteModule(() => import('./activity-page-content.tsx')),
    agent: cachedRouteModule(loadAgentProfileContent),
    chat: cachedRouteModule(() => import('./chat-page-content.tsx')),
    inbox: cachedRouteModule(() => import('../../features/decisions/decisions-inbox.tsx')),
    issue: cachedRouteModule(() => import('../../features/issues/issue-page.tsx')),
    issues: cachedRouteModule(() => import('../../features/issues/issues-page.tsx')),
    pullRequest: cachedRouteModule(
        () => import('../../features/pull-requests/pull-request-page.tsx')
    ),
    settingsSection: cachedRouteModule(() => import('./settings-route.tsx')),
    task: cachedRouteModule(() => import('../../features/tasks/task-page.tsx')),
    tasks: cachedRouteModule(() => import('../../features/tasks/tasks-page.tsx')),
};

const routeModulesBySection: Record<
    AppSection,
    ReadonlyArray<() => Promise<Record<string, unknown>>>
> = {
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
    for (const load of routeModulesBySection[section]) {
        load().catch(() => undefined);
    }
}

export function preloadServerRoutes() {
    for (const section of Object.keys(routeModulesBySection) as AppSection[]) {
        preloadServerSection(section);
    }
}
