import * as React from 'react';
import { Navigate, type RouteObject, useParams } from 'react-router-dom';
import { serverRoute } from '../../features/servers/server-routes.ts';
import {
    AgentHomeRedirect,
    LegacyComputersRedirect,
    LegacyMemberRedirect,
    RetiredPageRedirect,
} from './legacy-redirects.tsx';
import { readServerRouteShells } from './server-route-modules.ts';

export function serverPageRoutes({ desktop }: { desktop: boolean }) {
    return [
        { index: true, Component: serverRouteComponent('ServerDefaultPage') },
        { path: 'search', Component: serverRouteComponent('SearchRoute') },
        { path: 'archived', element: <Navigate replace to="../settings/archived" /> },
        { path: 'chats/:chatId', Component: serverRouteComponent('ChatRoute') },
        { path: 'captain/:agentId', Component: serverRouteComponent('CaptainChatRoute') },
        { path: 'inbox', Component: serverRouteComponent('InboxPage') },
        { path: 'issues', Component: serverRouteComponent('IssuesPageRoute') },
        { path: 'issues/:code', Component: serverRouteComponent('IssuePageRoute') },
        { path: 'tasks', Component: serverRouteComponent('TasksPageRoute') },
        { path: 'tasks/:shortId', Component: serverRouteComponent('TaskPageRoute') },
        {
            path: 'pulls/:owner/:repo/:number',
            Component: serverRouteComponent('PullRequestPageRoute'),
        },
        { path: 'activity', Component: serverRouteComponent('ActivityPage') },
        { path: 'artifacts/:artifactKey?', Component: serverRouteComponent('SharedArtifactsPage') },
        { path: 'agents/:agentId', element: <AgentHomeRedirect /> },
        { path: 'agents/:agentId/:section', Component: serverRouteComponent('AgentProfileRoute') },
        { path: 'members/agents/:agentId/*', element: <LegacyMemberRedirect kind="agents" /> },
        { path: 'members/humans/:userId', element: <LegacyMemberRedirect kind="humans" /> },
        { path: 'members/*', element: <Navigate replace to="../settings/members" /> },
        { path: 'computers', element: <LegacyComputersRedirect /> },
        { path: 'connections', element: <Navigate replace to="../settings/connections" /> },
        {
            path: 'settings',
            Component: serverRouteComponent('ServerSettingsPage'),
            children: [
                { index: true, element: <Navigate replace to="profile" /> },
                {
                    path: 'members/agents/:agentId/*',
                    element: <LegacyMemberRedirect kind="agents" />,
                },
                {
                    path: 'members/humans/:userId',
                    Component: serverRouteComponent('DeferredSettingsHumanRoute'),
                },
                {
                    path: 'connections/:connectionId',
                    Component: serverRouteComponent('DeferredSettingsConnectionRoute'),
                },
                {
                    path: 'projects/:projectId',
                    Component: serverRouteComponent('DeferredSettingsProjectRoute'),
                },
                {
                    path: 'computers/:computerId',
                    Component: serverRouteComponent('DeferredSettingsDeviceRoute'),
                },
                {
                    path: ':section',
                    Component: serverRouteComponent('DeferredSettingsSectionRoute'),
                },
            ],
        },
        { path: 'threads/:chatId/:anchorMessageId', element: <RetiredPageRedirect /> },
        ...(desktop ? desktopPageRoutes : []),
        { path: '*', element: <ServerUnknownPage /> },
    ] satisfies RouteObject[];
}

const FilesPageRoute = React.lazy(async () => ({
    default: (await import('./desktop-tab-pages.tsx')).FilesPageRoute,
}));

const desktopPageRoutes: RouteObject[] = [
    { path: 'files/:chatId', element: deferred(<FilesPageRoute />) },
];

function deferred(element: React.ReactNode) {
    return <React.Suspense fallback={null}>{element}</React.Suspense>;
}

function ServerUnknownPage() {
    const { slug = '' } = useParams();
    return <Navigate replace to={serverRoute(slug)} />;
}

function serverRouteComponent(exportName: keyof ReturnType<typeof readServerRouteShells>) {
    return function ServerRouteFrame() {
        const Component = readServerRouteShells()[exportName];
        return <Component />;
    };
}
