import type { TaskReasoningEffort } from '@haus/api';
import * as React from 'react';
import type { HomeCaptain } from './home-captain-picker.tsx';
import { homeDraftProject, keepHomeDraftProject } from './home-draft.ts';
import { homeEffort } from './home-model-effort.ts';
import type { HomeProject } from './home-project-picker.tsx';
import { useHomeRepoChoice } from './home-repo-memory.ts';
import { useHomeMachines, useHomeModels } from './home-session-pickers.tsx';

export function useHomeChoices({
    captain,
    draftKey,
    initialProjectId,
    projects,
    serverId,
}: {
    captain: HomeCaptain | null;
    draftKey: string;
    initialProjectId: string;
    projects: readonly HomeProject[];
    serverId: string;
}) {
    const [draftProjectId] = React.useState(() => homeDraftProject(draftKey));
    const [chosenProjectId, setProjectId] = React.useState<null | string>(null);
    const [machineId, setMachineId] = React.useState<null | string>(null);
    const [modelId, setModelId] = React.useState<null | string>(null);
    const [chosenEffort, setEffort] = React.useState<null | TaskReasoningEffort>(null);

    const own = captainChoices(captain, projects);
    const projectId = chosenProjectId ?? own.projectId ?? draftProjectId ?? initialProjectId;
    React.useEffect(() => keepHomeDraftProject(draftKey, projectId), [draftKey, projectId]);
    const project = projects.find((entry) => entry.id === projectId) ?? projects[0];

    const repo = useHomeRepoChoice(serverId, project?.id);
    const { fallback: projectMachine, machines } = useHomeMachines(serverId, project?.id);
    const { fallback: firstModel, models } = useHomeModels(serverId);
    const machine =
        machines.find((entry) => entry.id === (machineId ?? own.machineId)) ?? projectMachine;
    const model = models.find((entry) => entry.model.id === (modelId ?? own.modelId)) ?? firstModel;
    return {
        effort: homeEffort(model?.model ?? null, chosenEffort),
        machine,
        machines,
        model,
        models,
        project,
        repo,
        setEffort,
        setMachineId,
        setModelId,
        setProjectId,
    };
}

function captainChoices(captain: HomeCaptain | null, projects: readonly HomeProject[]) {
    if (!captain) {
        return { machineId: null, modelId: null, projectId: null };
    }
    const home = projects.find(({ participantAgentIds }) =>
        participantAgentIds.includes(captain.id)
    );
    return {
        machineId: captain.crewComputerId,
        modelId: captain.crewModel ?? captain.desiredModelId,
        projectId: home?.id ?? null,
    };
}
