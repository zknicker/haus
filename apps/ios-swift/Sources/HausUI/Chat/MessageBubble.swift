import SwiftUI

/// Whose bubble it is, which decides its fill and its ink.
enum TranscriptBubbleTone: Hashable, Sendable {
    /// A Captain's: neutral.
    case agent
    /// The viewer's: the place owner's colour, with black or white words.
    case own(AgentTint?)
    /// Another person's: a wash of the place owner's colour.
    case peer(AgentTint?)
}

/// A message's words in a bubble that hugs the text and never runs past its
/// `TranscriptBubbleColumn`. Its corner is its padding plus half a line, so a
/// one-line bubble is a capsule at every text size and a taller one grows from it.
struct MessageBubble: View {
    let blocks: [RichMessageBlock]
    var tone = TranscriptBubbleTone.agent

    @Environment(\.denseTranscript) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var lineHeight = TranscriptBubbleMetrics.lineHeight
    @ScaledMetric(relativeTo: .subheadline) private var denseLineHeight = TranscriptBubbleMetrics.denseLineHeight

    var body: some View {
        RichMessageContentView(blocks: blocks)
            .environment(\.richMessageLineHeight, isDense ? .denseBody : .assistantProse)
            .transcriptBubble(tone: tone, radius: radius)
    }

    var radius: CGFloat {
        TranscriptBubbleMetrics.radius(lineHeight: isDense ? denseLineHeight : lineHeight)
    }

    static func shape(radius: CGFloat) -> RoundedRectangle {
        RoundedRectangle(cornerRadius: radius, style: .circular)
    }

}

extension View {
    /// Pads content into a bubble of a tone's fill and ink, for anything a
    /// message draws in place of its words.
    func transcriptBubble(tone: TranscriptBubbleTone, radius: CGFloat) -> some View {
        modifier(BubbleInk(tone: tone))
            .padding(.vertical, TranscriptBubbleMetrics.verticalPadding)
            .padding(.horizontal, TranscriptBubbleMetrics.horizontalPadding)
            .background(tone.fill, in: MessageBubble.shape(radius: radius))
    }
}

private extension TranscriptBubbleTone {
    var fill: Color {
        switch self {
        case .agent: TranscriptTint.agentFill.color
        case .own(let tint): TranscriptTint.selfFill(tint).color
        case .peer(let tint): TranscriptTint.peerFill(tint).color
        }
    }
}

/// The viewer's words take the ink their fill calls for; every other bubble
/// keeps the page's.
private struct BubbleInk: ViewModifier {
    let tone: TranscriptBubbleTone

    @Environment(\.colorScheme) private var colorScheme

    func body(content: Content) -> some View {
        Group {
            if case .own(let tint) = tone {
                content
                    .environment(\.colorScheme, TranscriptTint.selfScheme(tint))
                    .environment(\.isOnBubbleInk, true)
            } else {
                content
            }
        }
        .environment(\.pageSchemeUnderBubble, colorScheme)
    }
}

/// Desktop's `--transcript-bubble-*` geometry, with the phone's body line.
enum TranscriptBubbleMetrics {
    static let verticalPadding = HausDesignTokens.bubblePaddingBlock
    static let horizontalPadding = HausDesignTokens.bubblePaddingInline
    /// The body's 15 pt type on 22 pt lines (`RichMessageLineHeight.assistantProse`).
    static let lineHeight: CGFloat = 22
    /// The dense body's 14.5 pt type on 20.5 pt lines (`RichMessageLineHeight.denseBody`).
    static let denseLineHeight: CGFloat = 20.5
    /// A bubble's share of the column it sits in.
    static let widthFraction: CGFloat = 0.75
    /// Desktop's `42rem` measure, which only the dense width reaches.
    static let maxWidth: CGFloat = 672
    /// A Captain's avatar and its gap to the bubble.
    static let avatarSize: CGFloat = 30
    static let avatarGap: CGFloat = 12
    /// A new author's air above, and a follow-up's.
    static let authorGap: CGFloat = 22
    static let followUpGap: CGFloat = 4

    static func radius(lineHeight: CGFloat) -> CGFloat {
        verticalPadding + lineHeight / 2
    }
}

/// Lays its one child against one edge at the child's own width, capped to a
/// share of the row, the way a message sits in a chat. One that `fills` takes
/// the whole share, however little it holds.
///
/// The child's ideal width is its unwrapped width, so a short message hugs its
/// words and a long one wraps at the cap.
struct TranscriptBubbleColumn: Layout {
    var edge = HorizontalEdge.trailing
    var fraction = TranscriptBubbleMetrics.widthFraction
    var fills = false

    nonisolated static func width(
        ideal: CGFloat,
        available: CGFloat,
        fraction: CGFloat = TranscriptBubbleMetrics.widthFraction
    ) -> CGFloat {
        max(0, min(ideal, available * fraction, TranscriptBubbleMetrics.maxWidth))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let child = subviews.first else { return .zero }
        guard let available = proposal.width, available.isFinite else {
            return child.sizeThatFits(.unspecified)
        }
        let width = width(of: child, available: available)
        let height = child.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
        return CGSize(width: available, height: height)
    }

    private func width(of child: LayoutSubview, available: CGFloat) -> CGFloat {
        let ideal = fills ? .infinity : child.sizeThatFits(.unspecified).width
        return Self.width(ideal: ideal, available: available, fraction: fraction)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let child = subviews.first else { return }
        let width = width(of: child, available: bounds.width)
        child.place(
            at: CGPoint(x: edge == .trailing ? bounds.maxX - width : bounds.minX, y: bounds.minY),
            anchor: .topLeading,
            proposal: ProposedViewSize(width: width, height: bounds.height)
        )
    }
}
