import type { Agent } from '@haus/api';
import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { activeProjects } from '../../lib/project-homes.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { ComputerDiskNotices } from '../computers/computer-disk-notices.tsx';
import { HomeBackground } from '../home-background/home-background.tsx';
import { composerDropSurfaceProps } from '../servers/chat/composer-file-drop.ts';
import { homeCaptainParam, homeRoute } from '../servers/server-routes.ts';
import { PageBand } from '../shell/page-band.tsx';
import type { HomeCaptain } from './home-captain-picker.tsx';
import { HomeComposer } from './home-composer.tsx';
import { HomeFirstRun } from './home-first-run.tsx';
import { homeState } from './home-state.ts';

export function CapyHomePage({
    canManage,
    serverId,
    slug,
}: {
    canManage: boolean;
    serverId: string;
    slug: string;
}) {
    useWindowTitle('Home');
    const navigate = useNavigate();
    const captainId = useSearchParams()[0].get(homeCaptainParam);
    const captains = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectCaptainChoices }
    ).data;
    const needsDeviceCount = canManage && captains?.length === 0;
    const devices = hausTrpc.computer.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, enabled: needsDeviceCount, select: countDevices }
    );
    const deviceCount = needsDeviceCount && !devices.isError ? devices.data : null;
    const listed = useProjects(serverId).data;
    const projects = React.useMemo(() => listed && activeProjects(listed), [listed]);
    const state = homeState({ captains, deviceCount, projects });

    return (
        <>
            <PageBand>
                <PageBand.Trail current="Home" />
            </PageBand>
            <HomeBackground />
            <div
                {...composerDropSurfaceProps}
                className="relative isolate flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-[8vh]"
            >
                <div className="relative flex w-full max-w-xl flex-col gap-4">
                    <ComputerDiskNotices />
                    {state.kind === 'ready' ? (
                        <HomeComposer
                            captain={state.captains.find(({ id }) => id === captainId) ?? null}
                            captains={state.captains}
                            initialProjectId={state.initialProjectId}
                            key={serverId}
                            onCaptainChange={(next) =>
                                navigate(homeRoute(slug, next), { replace: true })
                            }
                            projects={state.projects}
                            serverId={serverId}
                            slug={slug}
                        />
                    ) : null}
                    {state.kind === 'first-run' ? (
                        <HomeFirstRun
                            canManage={canManage}
                            needsCaptain={state.needsCaptain}
                            needsDevice={state.needsDevice}
                            needsProject={state.needsProject}
                            serverId={serverId}
                            slug={slug}
                        />
                    ) : null}
                </div>
            </div>
        </>
    );
}

function countDevices(devices: readonly unknown[]) {
    return devices.length;
}

function selectCaptainChoices(agents: Agent[]) {
    return agents.map(
        ({ avatarUrl, crewComputerId, crewModel, desiredModelId, displayName, id }) =>
            ({
                avatarUrl,
                crewComputerId,
                crewModel,
                desiredModelId,
                displayName,
                id,
            }) satisfies HomeCaptain
    );
}
