import SwiftUI

extension TaskChatView {
    static let workGap = TranscriptBubbleMetrics.authorGap

    @ViewBuilder
    func taskRow(_ item: TaskTranscriptItem, placement: TaskRunPlacement, isLast: Bool) -> some View {
        switch item {
        case .message(let entry):
            messageRow(entry, placement: placement, isLast: isLast)
        }
    }

    /// A message with the work that leads it: what runs did after their last
    /// reply before it, then, for an agent reply, the work since its run's
    /// previous reply. The last row also carries the work after every
    /// message, the live run's included.
    private func messageRow(_ entry: MessageTimelineEntry, placement: TaskRunPlacement, isLast: Bool) -> some View {
        let message = entry.message
        let grouping = entry.grouping
        let candidates = (placement.beforeMessage[message.id] ?? []) + (placement.inTurn[message.id].map { [$0] } ?? [])
        let leading = showsWork(candidates, placement: placement) ? candidates : []
        let trailing = isLast && showsWork(placement.trailing, placement: placement) ? placement.trailing : []
        return VStack(alignment: .leading, spacing: 0) {
            switch grouping.divider {
            case .time:
                TranscriptTimeDivider(date: message.createdAt)
                    .padding(.top, entry.isFirst ? 0 : 14)
                    .padding(.bottom, 8)
            case .day:
                TranscriptDayDivider(date: message.createdAt)
                    .padding(.top, entry.isFirst ? 0 : 12)
                    .padding(.bottom, 4)
            case nil:
                EmptyView()
            }
            // Work sits one turn gap from the blocks around it, even over a follow-up reply.
            if !leading.isEmpty {
                VStack(alignment: .leading, spacing: Self.workGap) { workStretches(leading, placement: placement) }
                    .padding(.top, entry.isFirst ? entry.topSpacing : max(entry.topSpacing, Self.workGap))
            }
            messageBody(entry, topSpacing: leading.isEmpty ? entry.topSpacing : Self.workGap)
            if !trailing.isEmpty {
                VStack(alignment: .leading, spacing: Self.workGap) { workStretches(trailing, placement: placement) }
                    .padding(.top, Self.workGap)
            }
        }
    }

    private func messageBody(_ entry: MessageTimelineEntry, topSpacing: CGFloat) -> some View {
        let message = entry.message
        let grouping = entry.grouping
        return MessageTimelineRow(
            message: message,
            isContinuation: grouping.isContinuation,
            showsReplyReference: grouping.showsReplyReference,
            isHighlighted: highlightedMessageID == message.id,
            isPressed: liftTarget == nil && message.id == heldMessageID,
            liftFrames: liftFrames,
            attachmentPreview: $attachmentPreview,
            attachmentTiles: attachmentTiles,
            visualHeights: visualHeights,
            reactionBoard: reactionBoard,
            onOpenInlineReply: revealInlineReply,
            onOpenAttachment: onOpenAttachment,
            accessibilityActions: accessibilityActions(for: entry),
            style: entry.style
        )
        .padding(.top, topSpacing)
        .environment(\.liveTaskDisc, liveTaskDisc)
    }

    func revealInlineReply(_ reference: MessageReplyReferencePresentation) {
        guard let item = projection.items.first(where: { $0.message?.id == reference.id }) else { return }
        reveal = TranscriptReveal(token: UUID(), id: item.id, animated: true)
        highlightedMessageID = reference.id
    }

    func fadeHighlight() async {
        guard highlightedMessageID != nil else { return }
        try? await Task.sleep(for: .milliseconds(1_500))
        guard !Task.isCancelled else { return }
        withAnimation(.easeOut(duration: 0.45)) { highlightedMessageID = nil }
    }

    func accessibilityActions(for entry: MessageTimelineEntry) -> MessageRowAccessibilityActions {
        .forMessage(
            entry.message,
            canReplyInline: false,
            onReact: { $liftTarget.setWithoutAnimation(MessageLiftTarget(message: entry.message, style: entry.style)) },
            onReply: {}
        )
    }

    static func liftEntry(for item: TaskTranscriptItem) -> MessageTimelineEntry? {
        switch item {
        case .message(let entry): entry.message.isPending ? nil : entry
        }
    }

    /// The reader's own send lands whole, at the top with room for the reply
    /// when "Scroll new messages to top" is on, as in every chat.
    func appendBehavior(
        previousItems: [TaskTranscriptItem],
        items: [TaskTranscriptItem],
        isNearNewest: Bool
    ) -> TranscriptAppendBehavior {
        let isLatestPending = items.last?.isPending == true
        return MessageTimelineTailScroll.behavior(
            decision: MessageTimelineTailScroll.decide(
                hadMessages: previousItems.contains { $0.message != nil },
                isNearBottom: isNearNewest && history.followsLatest,
                isLatestPending: isLatestPending
            ),
            isLatestPending: isLatestPending,
            scrollsNewMessagesToTop: scrollsNewMessagesToTop
        )
    }

    func rowRevision(placement: TaskRunPlacement) -> Int {
        var hasher = Hasher()
        hasher.combine(placement)
        hasher.combine(runContent.revision)
        hasher.combine(expandedStretchIDs)
        hasher.combine(expandedStepIDs)
        hasher.combine(expandedFailureRunIDs)
        hasher.combine(isRetryingCheckout)
        hasher.combine(recovery?.modelID)
        hasher.combine(recovery?.machine)
        hasher.combine(visualHeights.revision)
        hasher.combine(attachmentTiles.revision)
        hasher.combine(reactionBoard?.revision)
        hasher.combine(heldMessageID)
        hasher.combine(liftTarget?.id)
        hasher.combine(highlightedMessageID)
        hasher.combine(history.hasOlder)
        hasher.combine(history.isLoading)
        return hasher.finalize()
    }
}
