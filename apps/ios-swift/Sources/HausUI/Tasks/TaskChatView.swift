import HausModels
import SwiftUI

public struct TaskChatView: View {
    let header: TaskChatHeaderPresentation?
    let startedBy: TaskStartedByPresentation?
    /// The Task's Details and Setup, behind the `…` menu's Details.
    let details: TaskDetailsPresentation?
    let onOpenOrigin: () -> Void
    let onOpenPullRequest: (PullRequestReading) -> Void
    private let messageProvider: () -> [MessagePresentation]
    private let isLoaded: Bool
    private let isConnected: Bool
    private let isReadOnly: Bool
    let onSend: (String, [ComposerAttachment]) async -> Bool
    let onOpenAttachment: (MessageAttachmentPresentation) async throws -> URL
    let history: MessageHistoryNavigation
    private let engagementChatID: String?
    private let mentionOptions: [MentionOptionPresentation]
    private let onLoadMentionOptions: () async -> Void
    private let onVisibleMessagesChange: ([String]) -> Void
    /// The Task's fields and the writes that change them; nil while the Task
    /// is not loaded, which leaves the header read-only.
    let editing: TaskChatEditing?
    let unreadMessageID: String?
    /// The Task's Work pill over the composer; nil or hidden while it has no work.
    private let workPill: WorkPillState?
    private let onOpenWork: () -> Void
    /// The Task agent's runs, whose steps sit above its prose; nil draws none.
    let runs: TaskRunsSource?
    let taskAgentID: String?
    /// The run `task.get` says the Task's agent is on now.
    let taskActiveRunID: String?
    /// What a failed run's notice says and does; nil leaves it without buttons.
    let recovery: TaskRunRecovery?
    /// The Task agent's colour, which fills the viewer's bubbles.
    private let taskAgentTint: AgentTint?

    /// Owned above this screen, keyed by Server and Task, so leaving the Task
    /// keeps the draft and its staged files.
    @Binding private var draft: String
    let composerInteraction: ComposerInteraction
    @State var projection = TaskTranscriptProjection()
    @State var showsOutage = false
    @State private var holdExpired = false
    @State var composerOverhang: ComposerOverhang? = ComposerOverhang()
    @State var isNearNewest = true
    @State var reveal: TranscriptReveal?
    @State var highlightedMessageID: String?
    @State var attachmentPreview: AttachmentPreview?
    @State var attachmentTiles = AttachmentImageTileRegistry()
    @State var visualHeights = VisualHeightRegistry()
    @State var runContent = TaskRunsContent()
    @State var openWork = TaskOpenWork()
    @State var topHold: TranscriptTopHold?
    @State var isRetryingCheckout = false
    @State var isStopping = false
    @State var stopFailure: String?
    @Environment(\.reactionStickers) var reactionBoard
    @Environment(\.liveTaskDisc) var liveTaskDisc
    @Environment(\.shellChrome) var shellChrome
    @Environment(\.isDenseDetail) var isDenseDetail
    @State var liftTarget: MessageLiftTarget?
    @State var liftFrames = MessageLiftFrames()
    @State var heldMessageID: String?
    @State var unreadJump = TranscriptUnreadJump(messageID: nil)
    @State var isRenamePresented = false
    @State var renameDraft = ""
    @State var editFailure: String?
    @State var isDetailsPresented = false
    @State var keyboard: KeyboardInsetSample?
    @AppStorage(ScrollNewMessagesToTop.storageKey)
    var scrollsNewMessagesToTop = ScrollNewMessagesToTop.defaultValue
    @FocusState private var isComposerFocused: Bool
    @Namespace private var composerTransitionNamespace
    @Environment(\.composerPoseKey) private var composerPoseKey

    public init(
        header: TaskChatHeaderPresentation?,
        startedBy: TaskStartedByPresentation?,
        details: TaskDetailsPresentation? = nil,
        onOpenOrigin: @escaping () -> Void,
        onOpenPullRequest: @escaping (PullRequestReading) -> Void = { _ in },
        messages: @escaping () -> [MessagePresentation],
        isLoaded: Bool,
        isConnected: Bool = true,
        isReadOnly: Bool = false,
        draft: Binding<String>,
        composerInteraction: ComposerInteraction,
        onSend: @escaping (String, [ComposerAttachment]) async -> Bool,
        onOpenAttachment: @escaping (MessageAttachmentPresentation) async throws -> URL = { attachment in
            guard let localURL = attachment.localURL else { throw CancellationError() }
            return localURL
        },
        history: MessageHistoryNavigation = .init(),
        engagementChatID: String? = nil,
        landingMessageID: String? = nil,
        unreadMessageID: String? = nil,
        editing: TaskChatEditing? = nil,
        workPill: WorkPillState? = nil,
        onOpenWork: @escaping () -> Void = {},
        runs: TaskRunsSource? = nil,
        taskAgentID: String? = nil,
        taskActiveRunID: String? = nil,
        recovery: TaskRunRecovery? = nil,
        taskAgentTint: AgentTint? = nil,
        mentionOptions: [MentionOptionPresentation] = [],
        onLoadMentionOptions: @escaping () async -> Void = {},
        onVisibleMessagesChange: @escaping ([String]) -> Void = { _ in }
    ) {
        self.header = header
        self.startedBy = startedBy
        self.details = details
        self.onOpenOrigin = onOpenOrigin
        self.onOpenPullRequest = onOpenPullRequest
        self.messageProvider = messages
        self.isLoaded = isLoaded
        self.isConnected = isConnected
        self.isReadOnly = isReadOnly
        _draft = draft
        self.composerInteraction = composerInteraction
        self.onSend = onSend
        self.onOpenAttachment = onOpenAttachment
        self.history = history
        self.engagementChatID = engagementChatID
        self.unreadMessageID = unreadMessageID
        self.editing = editing
        self.workPill = workPill
        self.onOpenWork = onOpenWork
        self.runs = runs
        self.taskAgentID = taskAgentID
        self.taskActiveRunID = taskActiveRunID
        self.recovery = recovery
        self.taskAgentTint = taskAgentTint
        self.mentionOptions = mentionOptions
        self.onLoadMentionOptions = onLoadMentionOptions
        self.onVisibleMessagesChange = onVisibleMessagesChange
        _reveal = State(initialValue: landingMessageID.map {
            TranscriptReveal(token: UUID(), id: $0, animated: false, placement: .landing)
        })
    }

    static let firstPageHold = Duration.milliseconds(1_200)
    /// How far the header scrim reaches below the navigation bar: short of the
    /// transcript's own top clearance, so a resting first row stays crisp.
    static let scrimOverhang: CGFloat = 10

    public var body: some View {
        chrome(screen.ignoresSafeArea(.keyboard).onKeyboardInsetChange { keyboard = $0 })
            .connectionOutage(isConnected: isConnected, showsOutage: $showsOutage)
            .task { await onLoadMentionOptions() }
            .task(id: highlightedMessageID) { await fadeHighlight() }
            .task {
                guard !isLoaded else { return }
                try? await Task.sleep(for: Self.firstPageHold)
                holdExpired = true
            }
            .messageLift($liftTarget, board: reactionBoard)
            .carriesAcrossPoses(liftTarget, as: "liftTarget") { liftTarget = $0?.unplaced }
            .followsTaskRuns(runs: runs, agentID: taskAgentID, content: runContent, liveRunID: liveRunID)
            .taskStopFailureAlert($stopFailure)
            .carriesAcrossPoses(isComposerFocused, as: "composerFocus", key: .composerFocus(composerPoseKey)) {
                isComposerFocused = $0
            }
    }

    private var screen: some View {
        let messages = messageProvider()
        projection.update(
            messages: messages,
            style: TranscriptStyle.assistant
                .owned(by: taskAgentID, tint: taskAgentTint)
                .atWidth(isDense: isDenseDetail)
        )
        let items = projection.items
        let placement = runPlacement(messages: messages)
        let rowRevision = rowRevision(placement: placement)

        return GeometryReader { geometry in
            ZStack(alignment: .bottomLeading) {
                transcript(items: items, rowRevision: rowRevision, placement: placement)
                    .opacity(isLoaded || holdExpired ? 1 : 0)
                    .overlay(alignment: .top) {
                        if let engagementChatID {
                            HeaderEngagement(chatID: engagementChatID, style: .roster)
                        }
                    }
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        ComposerFloat {
                            VStack(spacing: 0) {
                                WorkPillSlot(state: workPill, open: onOpenWork)
                                if isReadOnly {
                                    ReadOnlyConversationNotice()
                                } else {
                                    MessageComposerView(
                                        text: $draft,
                                        interaction: composerInteraction,
                                        place: .task,
                                        isTextFocused: $isComposerFocused,
                                        mentionOptions: mentionOptions,
                                        transitionNamespace: composerTransitionNamespace,
                                        stop: composerStop,
                                        onSend: onSend
                                    )
                                }
                            }
                        }
                        .padding(.bottom, keyboardClearance(above: geometry.safeAreaInsets.bottom))
                        .composerScrim(isDense: isDenseDetail)
                    }
            }
            .composerAttachmentPortal(
                interaction: composerInteraction,
                transitionNamespace: composerTransitionNamespace
            )
            .composerPortalFreeze(
                interaction: composerInteraction,
                isTextFocused: $isComposerFocused,
                liveBottomInset: liveBottomInset(screen: geometry.safeAreaInsets.bottom)
            )
        }
        .background(HausPlatformColor.canvas)
        .environment(\.composerOverhang, composerOverhang)
        .attachmentPreview(
            $attachmentPreview,
            images: projection.imagePages,
            tiles: attachmentTiles,
            onOpen: onOpenAttachment
        )
        .onChange(of: projection.messageIDs) { _, ids in
            visualHeights.retain(messageIDs: Set(ids))
            if let landing = reveal, landing.placement == .landing, !ids.isEmpty, !ids.contains(landing.id) {
                reveal = nil
            }
        }
        .onChange(of: unreadMessageID, initial: true) { _, id in
            unreadJump = TranscriptUnreadJump(messageID: id)
        }
        .task(id: placement.outlineRunIDs) { await loadOutlines(placement.outlineRunIDs) }
        .task(id: placement.failureRunIDs) { await loadFailureJournals(placement.failureRunIDs) }
    }

    private func transcript(items: [TaskTranscriptItem], rowRevision: Int, placement: TaskRunPlacement) -> some View {
        GeometryReader { proxy in
            TranscriptListView(
                items: items,
                topInset: proxy.safeAreaInsets.top,
                bottomInset: proxy.safeAreaInsets.bottom,
                keyboardInset: keyboardClearance(above: 0) + (isComposerFocused ? MessageComposerView.typingGap : 0),
                showsAccessory: history.hasOlder,
                onAppend: { previousItems, items, isNearNewest in
                    appendBehavior(previousItems: previousItems, items: items, isNearNewest: isNearNewest)
                },
                reveal: reveal,
                topHold: topHold,
                isNearNewest: $isNearNewest,
                onContentTap: { isComposerFocused = false },
                onVisibleItems: observeVisibleMessages,
                onLongPress: { item, row, _ in
                    guard let entry = Self.liftEntry(for: item) else { return }
                    $liftTarget.setWithoutAnimation(MessageLiftTarget(
                        message: entry.message,
                        style: entry.style,
                        frame: liftFrames.frame(for: entry.message.id, inRow: row)
                    ))
                },
                onHoldChange: { item, _ in heldMessageID = item.flatMap(Self.liftEntry(for:))?.id },
                rowRevision: rowRevision,
                row: { item in taskRow(item, placement: placement, isLast: item.id == items.last?.id) },
                accessory: {
                    if history.hasOlder {
                        TranscriptLoadOlderButton(
                            title: "Load older messages",
                            isLoading: history.isLoading,
                            onLoad: history.loadOlder
                        )
                    }
                }
            )
            .transcriptTopDissolve(safeAreaTop: proxy.safeAreaInsets.top)
            .ignoresSafeArea(edges: shellChrome.transcriptIgnoredEdges)
            .overlay(alignment: .top) {
                ChromeTopScrim(fade: ChromeTopScrim.rowFade + Self.scrimOverhang)
                    .frame(height: proxy.safeAreaInsets.top + Self.scrimOverhang)
                    .frame(maxHeight: .infinity, alignment: .top)
                    .ignoresSafeArea()
            }
        }
        .overlay(alignment: .bottomTrailing) { jumpStack }
        .animation(.easeOut(duration: 0.18), value: jumps)
    }

    private func observeVisibleMessages(_ ids: [String]) {
        if unreadJump.messageID != nil {
            let next = unreadJump.observing(visibleIDs: ids, loadedIDs: projection.messageIDs)
            if next != unreadJump { unreadJump = next }
        }
        onVisibleMessagesChange(ids)
    }
}
