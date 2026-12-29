import SwiftUI

/// The three row shapes: a Captain's bubble at the start edge, a person's at
/// the end edge, and a Task agent's prose (desktop's
/// `chat-transcript-{agent,user}-turn.tsx`).
extension MessageTimelineRow {
    var agentRow: some View {
        let isLabeled = style.labelsCaptain(of: message)
        return VStack(alignment: .leading, spacing: 0) {
            if isNamed {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(message.author.name)
                        .hausFont(.transcriptName)
                        .foregroundStyle(TranscriptTint.nameInk(message.author.tint).color)
                        .layoutPriority(1)
                    replyNote
                }
                .lineLimit(1)
                .padding(.leading, rail + TranscriptBubbleMetrics.horizontalPadding)
                .padding(.bottom, 4)
            }
            replyQuote(edge: .leading)
                .padding(.leading, isLabeled ? rail : 0)
            HStack(alignment: .top, spacing: TranscriptBubbleMetrics.avatarGap) {
                if !isLabeled {
                    EmptyView()
                } else if isContinuation {
                    Color.clear.frame(width: avatarSize, height: 1)
                } else {
                    MessageAuthorAvatar(author: message.author, size: avatarSize)
                        .overlay(alignment: .bottomTrailing) {
                            if let cause = message.cause {
                                MessageCauseBadge(cause: cause)
                            }
                        }
                        .padding(.top, max(0, bubbleRadius - avatarSize / 2))
                }
                VStack(alignment: .leading, spacing: 4) {
                    bubble(tone: .agent, edge: .leading)
                    if !isLabeled {
                        footnote(alignment: .leading)
                    }
                    cards(alignment: .leading)
                    links(alignment: .leading)
                }
            }
        }
    }

    func personRow(tone: TranscriptBubbleTone) -> some View {
        VStack(alignment: .trailing, spacing: 0) {
            if isNamed {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(message.author.name)
                        .hausFont(.transcriptName)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .layoutPriority(1)
                    replyNote
                }
                .lineLimit(1)
                .padding(.trailing, TranscriptBubbleMetrics.horizontalPadding)
                .padding(.bottom, 4)
            }
            replyQuote(edge: .trailing)
            VStack(alignment: .trailing, spacing: 4) {
                bubble(tone: tone, edge: .trailing)
                footnote(alignment: .trailing)
                cards(alignment: .trailing)
                links(alignment: .trailing)
            }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
    }

    var proseRow: some View {
        VStack(alignment: .leading, spacing: 4) {
            replyQuote(edge: .leading)
            if message.prose.isEmpty {
                accessibilityAnchor
            } else {
                prose
                    .frame(maxWidth: TranscriptBubbleMetrics.maxWidth, alignment: .leading)
                    .reportsLiftFrame(message.id, to: liftFrames)
                    .environment(\.richMessageLineHeight, style.isDense ? .denseBody : .assistantProse)
                    .messageRowAccessibility(message, actions: accessibilityActions)
            }
            footnote(alignment: .leading)
            cards(alignment: .leading)
            links(alignment: .leading)
        }
    }

    @ViewBuilder
    func links(alignment: HorizontalAlignment) -> some View {
        let posts = style.links(of: message)
        if !posts.isEmpty {
            ChannelPostLinks(posts: posts, alignment: alignment)
        }
    }

    @ViewBuilder
    private func bubble(tone: TranscriptBubbleTone, edge: HorizontalEdge) -> some View {
        if let card = message.decision, let resolution = card.resolution {
            TranscriptBubbleColumn(edge: edge) {
                ResolvedDecision(card: card, resolution: resolution)
                    .transcriptBubble(tone: tone, radius: bubbleRadius)
                    .bubblePress(isPressed || isHighlighted)
                    .reportsLiftFrame(message.id, to: liftFrames)
                    .messageRowAccessibility(message, actions: accessibilityActions)
            }
            .padding(.top, showsQuote ? -TranscriptReplyQuote.overlap : 0)
            .zIndex(1)
        } else if message.prose.isEmpty {
            accessibilityAnchor
        } else {
            TranscriptBubbleColumn(edge: edge) {
                MessageBubble(blocks: message.richBlocks, tone: tone)
                    .bubblePress(isPressed || isHighlighted)
                    .reportsLiftFrame(message.id, to: liftFrames)
                    .messageRowAccessibility(message, actions: accessibilityActions)
            }
            .padding(.top, showsQuote ? -TranscriptReplyQuote.overlap : 0)
            .zIndex(1)
        }
    }

    @ViewBuilder
    private func replyQuote(edge: HorizontalEdge) -> some View {
        if showsQuote, let reference = message.inlineReply {
            TranscriptReplyQuote(
                reference: reference,
                author: message.author,
                edge: edge,
                radius: bubbleRadius,
                showsCaption: !isNamed,
                onOpen: { onOpenInlineReply(reference) }
            )
        }
    }

    @ViewBuilder
    private var replyNote: some View {
        if showsQuote, let reference = message.inlineReply {
            TranscriptReplyNote(reference: reference, author: message.author) {
                onOpenInlineReply(reference)
            }
        }
    }

    /// Whether the author's name leads the row, which then carries the reply's caption.
    private var isNamed: Bool {
        guard !isContinuation else { return false }
        switch MessageRowLayout(style: style, message: message) {
        case .agentBubble: return style.labelsCaptain(of: message)
        case .personBubble: return !message.author.isViewer && style.showsPeerNames
        case .prose: return false
        }
    }

    /// The fire a message answers, under its bubble, when no avatar carries its badge.
    @ViewBuilder
    private func footnote(alignment: HorizontalAlignment) -> some View {
        if let cause = message.cause {
            MessageCauseLine(cause: cause)
                .accessibilityHidden(true)
                .padding(.horizontal, TranscriptBubbleMetrics.horizontalPadding)
                .frame(maxWidth: .infinity, alignment: alignment == .trailing ? .trailing : .leading)
        }
    }

    /// With no words to carry it, the row's VoiceOver element still needs a
    /// place to live.
    private var accessibilityAnchor: some View {
        Color.clear
            .frame(width: 1, height: 1)
            .messageRowAccessibility(message, actions: accessibilityActions)
    }

    private var showsQuote: Bool {
        showsReplyReference && message.inlineReply != nil
    }

    private var rail: CGFloat {
        avatarSize + TranscriptBubbleMetrics.avatarGap
    }

    var bubbleRadius: CGFloat {
        TranscriptBubbleMetrics.radius(lineHeight: style.isDense ? denseBubbleLine : bubbleLine)
    }
}

extension HausTextRole {
    /// The name above a run of bubbles: desktop's 13 px medium.
    static let transcriptName = HausTextRole(size: HausDesignTokens.textSM, weight: .medium, textStyle: .footnote)
}
