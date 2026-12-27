import type { Agent } from '@haus/api';
import { parseAgentReferenceTarget } from '@haus/api/rich-references';
import * as React from 'react';
import type { ChannelMembers } from '../../lib/channel-membership.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import {
    useMentionComposerController,
    type MentionComposerState,
} from './mention-composer-controller.ts';
import { useMentionComposerScaffold } from './mention-composer-scaffold.ts';
import { MentionEditor } from './mention-editor.tsx';
import {
    buildAgentMentionOption,
    describeOutsideChannel,
    filterMentionOptionsForQuery,
    type MentionAgent,
} from './mention-options.ts';
import { MentionPicker } from './mention-picker.tsx';
import type { Mention, MentionOption } from './mention-types.ts';

export type { MentionComposerState } from './mention-composer-controller.ts';

export {
    resolveSkillScopeAgentIds,
    resolveSkillScopeAgentIdsKey,
} from './mention-composer-scaffold.ts';

export function useServerMentionComposer({
    agents,
    channel,
    chatTarget,
    content,
    mentions,
    mentionableAgentIds,
    onMentionsChange,
    onSubmit,
    onTextChange,
    serverId,
}: {
    agents: readonly Agent[];
    channel?: ChannelMembers;
    chatTarget: { agentId: string; kind: 'agent-dm' } | { chatId: string; kind: 'chat' };
    content: string;
    mentions?: readonly Mention[];
    mentionableAgentIds: readonly string[];
    onMentionsChange?: (mentions: Mention[]) => void;
    onSubmit?: () => void;
    onTextChange: (content: string) => void;
    serverId: string;
}) {
    const mentionAgents = React.useMemo<MentionAgent[]>(
        () =>
            agents.map((agent) => ({
                avatarUrl: agent.avatarUrl,
                id: agent.id,
                name: agent.displayName,
            })),
        [agents]
    );
    const scaffold = useMentionComposerScaffold({
        agentId: mentionableAgentIds[0] ?? '',
        mentions,
        mentionableAgentIds,
    });
    const targetAgentId = chatTarget.kind === 'agent-dm' ? chatTarget.agentId : null;
    const targetChatId = chatTarget.kind === 'chat' ? chatTarget.chatId : null;
    const input = React.useMemo(
        () =>
            targetAgentId
                ? {
                      agentId: targetAgentId,
                      agentIds: [...scaffold.skillScopeAgentIds],
                      serverId,
                      targetKind: 'captain' as const,
                  }
                : {
                      agentIds: [...scaffold.skillScopeAgentIds],
                      chatId: targetChatId ?? '',
                      serverId,
                  },
        [scaffold.skillScopeAgentIds, serverId, targetAgentId, targetChatId]
    );
    const optionsQuery = hausTrpc.chat.mentionOptions.useQuery(input, {
        enabled: scaffold.activeQuery !== null,
    });
    const utils = hausTrpc.useUtils();
    const options = React.useMemo(
        () =>
            filterMentionOptionsForQuery(
                (optionsQuery.data?.options ?? []).map((option) => {
                    const agentId =
                        option.kind === 'agent' ? parseAgentReferenceTarget(option.id) : null;
                    const shown: MentionOption = agentId
                        ? buildAgentMentionOption({ agentId, agents: mentionAgents })
                        : option;
                    return channel ? describeOutsideChannel(shown, channel) : shown;
                }),
                scaffold.activeQuery?.query ?? ''
            ),
        [channel, mentionAgents, optionsQuery.data?.options, scaffold.activeQuery?.query]
    );
    const prefetchMentionOptions = React.useCallback(() => {
        void utils.chat.mentionOptions.prefetch(input, queryPolicy.syncedSnapshot);
    }, [input, utils]);

    return useMentionComposerController({
        content,
        mentionOptionsState: {
            isPathSearchActive: false,
            isPathSearchLoading: optionsQuery.isLoading || optionsQuery.isFetching,
            options,
        },
        onMentionsChange,
        onSubmit,
        onTextChange,
        prefetchMentionOptions,
        scaffold,
    });
}

export function MentionComposerEditor({
    ariaLabel,
    autoFocus,
    composer,
    disabled,
    id,
    name,
    placeholder,
}: {
    ariaLabel: string;
    autoFocus?: boolean;
    composer: MentionComposerState;
    disabled?: boolean;
    id?: string;
    name: string;
    placeholder?: string;
}) {
    return (
        <MentionEditor
            ariaLabel={ariaLabel}
            autoFocus={autoFocus}
            disabled={disabled}
            id={id}
            mentions={composer.mentions}
            name={name}
            onActiveQueryChange={composer.onActiveQueryChange}
            onChange={composer.handleTextChange}
            onFocus={composer.prefetchMentionOptions}
            onKeyDown={composer.handleKeyDown}
            placeholder={placeholder}
            ref={composer.editorRef}
            value={composer.value}
        />
    );
}

export function MentionComposerPicker({ composer }: { composer: MentionComposerState }) {
    return (
        <MentionPicker
            activeIndex={composer.activeIndex}
            hasQuery={composer.hasQuery}
            isPathSearchActive={composer.isPathSearchActive}
            isPathSearchLoading={composer.isPathSearchLoading}
            onSelect={composer.handleMentionSelect}
            options={composer.options}
        />
    );
}
