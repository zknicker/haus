import type { Chat } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { Message01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useOptionalDesktopTabs } from '../../../hooks/desktop-tabs/desktop-tabs-context.ts';
import {
    type ScrollToMessage,
    useChatMessageNavigation,
} from '../../../hooks/servers/use-chat-message-navigation.ts';
import { useChatMessages } from '../../../hooks/servers/use-chat-messages.ts';
import { useDmEnsure } from '../../../hooks/servers/use-dm-ensure.ts';
import { useHumanDirectory } from '../../../hooks/servers/use-human-directory.ts';
import { WindowTitle } from '../../../hooks/shell/use-window-title.ts';
import { useViewportBelow } from '../../../hooks/use-viewport-below.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import {
    type AgentPanelSubject,
    agentPanelKey,
    agentPanelSubject,
} from '../../agent-panel/agent-panel-model.ts';
import { AgentPanel } from '../../agent-panel/agent-panel.tsx';
import { LiveRequest } from '../../agent-panel/live/live-toggle.tsx';
import { CaptainTabs } from '../../captain-tabs/captain-tabs.tsx';
import { useCaptainTranscriptReady } from '../../captain-tabs/use-captain-transcript-ready.ts';
import { ChatDetailFrame } from '../../chats/chat-detail-frame.tsx';
import type { TranscriptRenderWindowHandle } from '../../chats/use-transcript-render-window.ts';
import { PageTopbar } from '../../shell/shell-topbar.tsx';
import { ChatReadState } from './chat-read-state.tsx';
import { ChatTopbar } from './chat-topbar.tsx';
import { ChatTranscript } from './chat-transcript.tsx';
import { ChatViewFooter } from './chat-view-footer.tsx';
import { ChatViewSidePanel } from './chat-view-side-panel.tsx';
import { composerDropSurfaceProps } from './composer-file-drop.ts';
import { useChatArtifactPanel } from './use-artifact-panel.ts';
import { useChatFilesPane } from './use-chat-files-pane.ts';
import { useChatInlineReply } from './use-chat-inline-reply.ts';
import { useChatReferenceActivation } from './use-chat-reference-activation.ts';
import { useChatRouteMessage } from './use-chat-route-message.ts';
import { usePendingChatMessages } from './use-pending-messages.ts';
import { useVisibleChatSequenceSource } from './use-visible-chat-sequence.ts';

export function ChatView({
    chat,
    onOpenChat,
    server,
}: {
    chat: Chat;
    onOpenChat: (chatId: string) => void;
    server: ServerDetail;
}) {
    const desktopTabs = useOptionalDesktopTabs() !== null;
    const filesPane = useChatFilesPane(chat.id);
    const artifactState = useChatArtifactPanel(chat.id);
    const paneTakeover = useViewportBelow(1024);
    const messages = useChatMessages(chat.serverId, chat.id);
    const { clearInlineReply, clearSentInlineReply, inlineReply, selectInlineReply } =
        useChatInlineReply(chat.id);
    const transcriptRef = React.useRef<HTMLDivElement | null>(null);
    const scrollerRef = React.useRef<ScrollToMessage | null>(null);
    const renderWindowRef = React.useRef<TranscriptRenderWindowHandle | null>(null);
    const { revealMessage } = useChatMessageNavigation({
        chatId: chat.id,
        renderWindow: renderWindowRef,
        scroller: scrollerRef,
        transcript: transcriptRef,
        fetchOlderHistory: messages.fetchOlderHistory,
        hasOlderHistory: messages.hasOlderHistory,
        messages: messages.data?.entries,
    });
    const pendingMessages = usePendingChatMessages(chat.id, messages.data?.entries);
    const transcriptMessages = messages.data?.entries;
    const transcriptReady = useCaptainTranscriptReady(chat, transcriptMessages !== undefined);
    useChatRouteMessage({
        chatId: chat.id,
        ready: transcriptReady,
        revealMessage,
        serverId: chat.serverId,
    });
    const visibleSequence = useVisibleChatSequenceSource();
    const { error: ensureDmError, mutate: ensureDm } = useDmEnsure(onOpenChat);
    const humans = useHumanDirectory(chat.serverId);
    const peerRetired = chat.kind === 'captain' && chat.peerAgentRetired;
    const chatName =
        chat.kind === 'channel'
            ? (chat.name ?? 'project')
            : chat.peerAgentId
              ? (chat.peerAgentDisplayName ?? 'Captain')
              : `DM · ${humans.name(chat.peerUserId)}`;
    const openArtifact = artifactState.open;
    const startDm = React.useCallback(
        (peerUserId: string) => ensureDm({ peerUserId, serverId: chat.serverId }),
        [chat.serverId, ensureDm]
    );
    const handleReferenceActivate = useChatReferenceActivation(onOpenChat);
    const panelSubject = agentPanelSubject(chat);
    return (
        <section
            aria-label={chatName}
            className="relative flex min-h-0 flex-1"
            data-slot="chat-surface"
            {...composerDropSurfaceProps}
        >
            <WindowTitle title={chat.kind === 'channel' ? `#${chatName}` : chatName} />
            {desktopTabs ? (
                <h1 className="sr-only">{chatName}</h1>
            ) : (
                <PageTopbar>
                    <ChatTopbar
                        artifactVisible={artifactState.visible}
                        chat={chat}
                        chatName={chatName}
                        onOpenFiles={filesPane.open}
                        onToggleArtifacts={artifactState.toggleVisible}
                        panelKey={panelSubject ? agentPanelKey(panelSubject) : null}
                        server={server}
                    />
                </PageTopbar>
            )}
            {desktopTabs ? null : (
                <ChatViewSidePanel
                    artifactState={artifactState}
                    chat={chat}
                    filesPane={filesPane}
                    messages={messages.data?.entries}
                    takeover={paneTakeover}
                />
            )}
            <ChatColumn captain={panelSubject} captainName={chatName}>
                <ChatDetailFrame
                    activeReplies={[]}
                    chatId={chat.id}
                    empty={
                        <EmptyState>
                            <EmptyState.Header>
                                <EmptyState.Media variant="icon">
                                    <Icon aria-hidden="true" icon={Message01Icon} />
                                </EmptyState.Media>
                                <EmptyState.Title>No messages yet</EmptyState.Title>
                                <EmptyState.Description>
                                    {chat.kind === 'channel'
                                        ? `Start the conversation in #${chatName}.`
                                        : `Send the first message to ${chatName}.`}
                                </EmptyState.Description>
                            </EmptyState.Header>
                        </EmptyState>
                    }
                    error={messages.error}
                    fetchOlderHistory={() => {
                        void messages.fetchOlderHistory();
                    }}
                    footer={
                        <>
                            <ChatReadState
                                chatId={messages.data ? chat.id : undefined}
                                enabled
                                serverId={messages.data ? chat.serverId : undefined}
                                visibleSequence={visibleSequence}
                            />
                            <LiveRequest subject={panelSubject} serverId={server.id} />
                            <ChatViewFooter
                                chat={chat}
                                chatName={chatName}
                                ensureDmError={ensureDmError}
                                inlineReply={inlineReply}
                                onInlineReplyCancel={clearInlineReply}
                                onInlineReplySent={clearSentInlineReply}
                                peerRetired={peerRetired}
                                server={server}
                            />
                        </>
                    }
                    hasOlderHistory={messages.hasOlderHistory}
                    hasTransientTimelineContent={pendingMessages.length > 0}
                    historyLoaded={Boolean(messages.data)}
                    isFetchingOlderHistory={messages.isFetchingOlderHistory}
                    isPending={messages.isPending}
                    rowCount={transcriptMessages?.length ?? 0}
                    scrollerRef={scrollerRef}
                    renderTimelineContent={(scrollContentRef) => (
                        <ChatTranscript
                            chatId={chat.id}
                            messages={transcriptMessages}
                            onOpenArtifact={openArtifact}
                            onOpenInlineReply={revealMessage}
                            onReferenceActivate={handleReferenceActivate}
                            onSelectInlineReply={selectInlineReply}
                            onStartDm={startDm}
                            onVisibleSequenceChange={visibleSequence.set}
                            ownerAgentId={
                                chat.kind === 'captain'
                                    ? (chat.peerAgentId ?? undefined)
                                    : undefined
                            }
                            pendingMessages={pendingMessages}
                            renderWindowRef={renderWindowRef}
                            replyTargetMessageId={inlineReply?.messageId}
                            scrollContentRef={scrollContentRef}
                            serverId={chat.serverId}
                            turnDetailsAccess={server.role === 'member' ? 'summary' : 'journal'}
                            viewerUserId={server.viewerUserId}
                        />
                    )}
                    transcriptRef={transcriptRef}
                />
            </ChatColumn>
            {panelSubject ? <AgentPanel server={server} subject={panelSubject} /> : null}
        </section>
    );
}

function ChatColumn({
    captain,
    captainName,
    children,
}: {
    captain: AgentPanelSubject | null;
    captainName: string;
    children: React.ReactNode;
}) {
    return captain?.kind === 'captain' ? (
        <CaptainTabs captainId={captain.agentId} captainName={captainName}>
            {children}
        </CaptainTabs>
    ) : (
        children
    );
}
