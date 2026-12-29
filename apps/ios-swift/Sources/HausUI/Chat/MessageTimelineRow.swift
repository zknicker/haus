import SwiftUI

/// One transcript message: the quote it replies to, what it said in the shape
/// its place asks for, its footnote, its attachments, and the cards that hang
/// off it.
///
/// Split out of `MessageTimelineView` so the screen keeps only the list, the
/// reveal, and the screen-owned registries the rows write into.
struct MessageTimelineRow: View {
    let message: MessagePresentation
    let isContinuation: Bool
    /// Whether the reply quote leads this row (`TranscriptRowGrouping`).
    var showsReplyReference = true
    let isHighlighted: Bool
    /// Held under a finger, or lifted.
    var isPressed = false
    /// Where the row reports its liftable shape for a long press.
    var liftFrames: MessageLiftFrames?
    @Binding var attachmentPreview: AttachmentPreview?
    let attachmentTiles: AttachmentImageTileRegistry
    let visualHeights: VisualHeightRegistry
    let reactionBoard: ReactionStickerBoard?
    let onOpenInlineReply: (MessageReplyReferencePresentation) -> Void
    let onOpenAttachment: (MessageAttachmentPresentation) async throws -> URL
    /// The lift's actions, for VoiceOver.
    var accessibilityActions: MessageRowAccessibilityActions = .none
    var style = TranscriptStyle.bubbles
    /// One message inside an open exchange between two Captains.
    var isExchangeLine = false

    @ScaledMetric(relativeTo: .subheadline) var bubbleLine = TranscriptBubbleMetrics.lineHeight
    @ScaledMetric(relativeTo: .subheadline) var denseBubbleLine = TranscriptBubbleMetrics.denseLineHeight
    @ScaledMetric(relativeTo: .subheadline) var avatarSize = TranscriptBubbleMetrics.avatarSize
    @Environment(\.dynamicTypeSize) var dynamicTypeSize
    @ScaledMetric(relativeTo: .subheadline) var exchangeFace = CaptainExchangeMetrics.faceSize

    var body: some View {
        Group {
            if isExchangeLine {
                exchangeRow
            } else {
                switch MessageRowLayout(style: style, message: message) {
                case .agentBubble: agentRow
                case .personBubble(let tone): personRow(tone: tone)
                case .prose: proseRow
                }
            }
        }
        .environment(\.denseTranscript, style.isDense)
        .failedSendControls(message)
        .modifier(ReactionThud(stamps: reactionBoard?.stamps(messageID: message.id) ?? [:]))
        .modifier(ReactionObservation(messageID: message.id, reactions: message.reactions, board: reactionBoard))
        .messageRowTint(isHighlighted: isHighlighted && !pressesBubble, isPressed: isPressed && !pressesBubble)
    }

    /// A bubble answers a resting finger or a reveal itself; prose has no shape of its
    /// own, so its row tints.
    private var pressesBubble: Bool {
        guard !isExchangeLine, !message.prose.isEmpty else { return false }
        return MessageRowLayout(style: style, message: message) != .prose
    }

    @ViewBuilder
    var prose: some View {
        if !message.prose.isEmpty {
            RichMessageContentView(blocks: message.richBlocks)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// Everything that hangs off what the message said: visuals, attachments,
    /// the Workers it started, reactions, the failed-send caption, the claim, and Tasks.
    @ViewBuilder
    func cards(alignment: HorizontalAlignment) -> some View {
        let frameAlignment: Alignment = alignment == .trailing ? .trailing : .leading
        MessageVisualStack(
            message: message,
            heights: visualHeights,
            topPadding: message.prose.isEmpty ? 0 : 3
        )
        if let decision = message.decision, decision.resolution == nil {
            MessageDecisionCard(card: decision) {
                if !message.attachments.isEmpty {
                    attachmentGroup
                }
            }
            .frame(maxWidth: .infinity, alignment: frameAlignment)
        } else if !message.attachments.isEmpty {
            MessageAttachmentGroup(
                attachments: message.attachments,
                isPending: message.isPending,
                preview: $attachmentPreview,
                tiles: attachmentTiles,
                onOpen: onOpenAttachment
            )
            .padding(.top, hasBodyAbove ? 3 : 0)
            .frame(maxWidth: .infinity, alignment: frameAlignment)
        }
        if !message.isPending {
            ReactionPileView(messageID: message.id, reactions: message.reactions, board: reactionBoard)
                .frame(maxWidth: .infinity, alignment: frameAlignment)
        }
        if message.isSendFailed {
            NotSentCaption(refusal: message.sendRefusal)
                .frame(maxWidth: .infinity, alignment: frameAlignment)
        }
        MessageClaimMark(claim: message.claim)
        if !message.tasks.isEmpty {
            TaskPreviewStack(tasks: message.tasks)
        }
    }

    /// A Decision's media, inside its card.
    private var attachmentGroup: some View {
        MessageAttachmentGroup(
            attachments: message.attachments,
            preview: $attachmentPreview,
            tiles: attachmentTiles,
            onOpen: onOpenAttachment
        )
    }

    /// Whether anything the message itself says sits above the cards below it.
    private var hasBodyAbove: Bool {
        !(message.prose.isEmpty && message.visuals.isEmpty)
    }
}

/// Which shape a message takes in a transcript style.
enum MessageRowLayout: Equatable, Sendable {
    /// A Captain at the start edge: avatar, coloured name, neutral bubble.
    case agentBubble
    /// A person at the end edge, in their tinted bubble.
    case personBubble(TranscriptBubbleTone)
    /// A Task chat's own agent, as plain prose under its run steps.
    case prose

    init(style: TranscriptStyle, message: MessagePresentation) {
        switch TranscriptSpeaker(message) {
        case .captain:
            let ownsPlace = style.ownerAgentID.map { $0 == message.author.id } ?? true
            self = style.layout == .assistant && ownsPlace ? .prose : .agentBubble
        case .person:
            let isOwn = message.author.isViewer || message.isPending
            self = .personBubble(isOwn ? .own(style.ownerTint) : .peer(style.ownerTint))
        }
    }
}
