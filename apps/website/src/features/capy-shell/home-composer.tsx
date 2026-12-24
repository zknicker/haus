import * as React from 'react';
import { useRepos } from '../../hooks/repos/use-repos.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { useReadsLanded } from '../../lib/use-reads-landed.ts';
import { cn } from '../../lib/utils.ts';
import { hasChatComposerPayload } from '../servers/chat/chat-composer-presentation.ts';
import { useChatDraft } from '../servers/chat/use-chat-draft.ts';
import { type HomeCaptain, HomeCaptainPicker } from './home-captain-picker.tsx';
import { homeDraftKey } from './home-draft.ts';
import { HomeModelPicker } from './home-model-picker.tsx';
import { type HomeProject, HomeProjectPicker } from './home-project-picker.tsx';
import { useHomePromptFocusRequests } from './home-prompt-focus.ts';
import { HomePrompt } from './home-prompt.tsx';
import { HomeRepoPickers } from './home-repo-pickers.tsx';
import { HomeMachinePicker } from './home-session-pickers.tsx';
import { useHomeChoices } from './use-home-choices.ts';
import { useHomeSend } from './use-home-send.ts';

export function HomeComposer({
    captain,
    captains,
    initialProjectId,
    onCaptainChange,
    projects,
    serverId,
    slug,
}: {
    captain: HomeCaptain | null;
    captains: readonly HomeCaptain[];
    initialProjectId: string;
    onCaptainChange: (captainId: string | null) => void;
    projects: readonly HomeProject[];
    serverId: string;
    slug: string;
}) {
    const draftKey = homeDraftKey(serverId);
    const draft = useChatDraft(draftKey);
    const sendHome = useHomeSend({ draftKey, slug });
    const choices = useHomeChoices({ captain, draftKey, initialProjectId, projects, serverId });
    const { effort, machine, model, project, repo } = choices;
    const composerRef = React.useRef<HTMLDivElement>(null);
    const focusPrompt = React.useCallback(
        () =>
            composerRef.current
                ?.querySelector<HTMLTextAreaElement>('[data-slot="prompt-input-textarea"]')
                ?.focus(),
        []
    );
    useHomePromptFocusRequests(focusPrompt);

    const pickersLanded = useReadsLanded(
        useComputers(serverId),
        useModelConnections(serverId),
        useRepos(serverId)
    );
    const hasPayload = hasChatComposerPayload({
        attachmentCount: draft.attachments.length,
        content: draft.content,
    });
    const ask =
        project && machine && model && hasPayload && !sendHome.isPending
            ? {
                  attachments: draft.attachments,
                  captainId: captain?.id ?? null,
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
                <HomeProjectPicker
                    onChange={choices.setProjectId}
                    project={project}
                    projects={projects}
                />
                {captain ? (
                    <HomeCaptainPicker
                        captain={captain}
                        captains={captains}
                        onChange={(next) => {
                            if (next === null) {
                                choices.setProjectId(project?.id ?? null);
                            }
                            onCaptainChange(next);
                        }}
                    />
                ) : null}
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
                <HomeMachinePicker
                    machine={machine}
                    machines={choices.machines}
                    onChange={choices.setMachineId}
                />
                <HomeModelPicker
                    effort={effort}
                    model={model}
                    models={choices.models}
                    onEffortChange={choices.setEffort}
                    onModelChange={choices.setModelId}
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
