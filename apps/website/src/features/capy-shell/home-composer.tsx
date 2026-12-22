import type { TaskReasoningEffort } from '@haus/api';
import * as React from 'react';
import { useRepos } from '../../hooks/repos/use-repos.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { useReadsLanded } from '../../lib/use-reads-landed.ts';
import { cn } from '../../lib/utils.ts';
import { hasChatComposerPayload } from '../servers/chat/chat-composer-presentation.ts';
import { useChatDraft } from '../servers/chat/use-chat-draft.ts';
import { homeDraftKey, homeDraftProject, keepHomeDraftProject } from './home-draft.ts';
import { homeEffort } from './home-model-effort.ts';
import { HomeModelPicker } from './home-model-picker.tsx';
import { type HomeProject, HomeProjectPicker } from './home-project-picker.tsx';
import { useHomePromptFocusRequests } from './home-prompt-focus.ts';
import { HomePrompt } from './home-prompt.tsx';
import { useHomeRepoChoice } from './home-repo-memory.ts';
import { HomeRepoPickers } from './home-repo-pickers.tsx';
import { HomeMachinePicker, useHomeMachines, useHomeModels } from './home-session-pickers.tsx';
import { useHomeSend } from './use-home-send.ts';

export function HomeComposer({
    initialProjectId,
    projects,
    serverId,
    slug,
}: {
    initialProjectId: string;
    projects: readonly HomeProject[];
    serverId: string;
    slug: string;
}) {
    const draftKey = homeDraftKey(serverId);
    const draft = useChatDraft(draftKey);
    const sendHome = useHomeSend({ draftKey, slug });
    const [projectId, setProjectId] = React.useState(
        () => homeDraftProject(draftKey) ?? initialProjectId
    );
    React.useEffect(() => keepHomeDraftProject(draftKey, projectId), [draftKey, projectId]);
    const [machineId, setMachineId] = React.useState<null | string>(null);
    const [modelId, setModelId] = React.useState<null | string>(null);
    const [chosenEffort, setChosenEffort] = React.useState<null | TaskReasoningEffort>(null);
    const composerRef = React.useRef<HTMLDivElement>(null);
    const focusPrompt = React.useCallback(
        () =>
            composerRef.current
                ?.querySelector<HTMLTextAreaElement>('[data-slot="prompt-input-textarea"]')
                ?.focus(),
        []
    );
    useHomePromptFocusRequests(focusPrompt);

    const project = projects.find((entry) => entry.id === projectId) ?? projects[0];
    const repo = useHomeRepoChoice(serverId, project?.id);
    const { fallback: projectMachine, machines } = useHomeMachines(serverId, project?.id);
    const { fallback: firstModel, models } = useHomeModels(serverId);
    const pickersLanded = useReadsLanded(
        useComputers(serverId),
        useModelConnections(serverId),
        useRepos(serverId)
    );
    const machine = machines.find((entry) => entry.id === machineId) ?? projectMachine;
    const model = models.find((entry) => entry.model.id === modelId) ?? firstModel;
    const effort = homeEffort(model?.model ?? null, chosenEffort);
    const hasPayload = hasChatComposerPayload({
        attachmentCount: draft.attachments.length,
        content: draft.content,
    });
    const ask =
        project && machine && model && hasPayload && !sendHome.isPending
            ? {
                  attachments: draft.attachments,
                  computerId: machine.id,
                  model: model.model.id,
                  projectChatId: project.id,
                  reasoningEffort: effort,
                  repo: repo.choice.repo ? { name: repo.choice.repo, ref: repo.choice.ref } : null,
                  serverId,
                  text: draft.content,
              }
            : null;
    const error = draft.attachmentError ?? sendHome.error;
    return (
        <div className="home-composer flex w-full flex-col gap-2" ref={composerRef}>
            <div className="home-composer__project flex items-center gap-1">
                <HomeProjectPicker onChange={setProjectId} project={project} projects={projects} />
            </div>
            <HomePrompt
                canSend={ask !== null}
                draft={draft}
                isPending={sendHome.isPending}
                onFocus={focusPrompt}
                onSend={() => {
                    if (ask) {
                        draft.clearAttachmentError();
                        sendHome.send(ask);
                    }
                }}
            />
            <div
                className={cn(
                    'home-composer__pickers flex items-center gap-2',
                    pickersLanded ? null : 'invisible'
                )}
            >
                <HomeMachinePicker machine={machine} machines={machines} onChange={setMachineId} />
                <HomeModelPicker
                    effort={effort}
                    model={model}
                    models={models}
                    onEffortChange={setChosenEffort}
                    onModelChange={setModelId}
                />
                <HomeRepoPickers
                    choice={repo.choice}
                    onChange={repo.remember}
                    serverId={serverId}
                />
            </div>
            {error ? <p className="text-danger text-sm">{error}</p> : null}
        </div>
    );
}
