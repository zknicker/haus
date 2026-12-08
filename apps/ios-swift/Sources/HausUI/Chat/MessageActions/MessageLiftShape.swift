import SwiftUI

/// A lifted message drawn in its own shape: a Captain's or a person's bubble
/// in its fill, or a Task agent's prose on a card. A message too tall for the
/// screen is cut to `height` and keeps its rounded foot.
struct MessageLiftShape: View {
    let target: MessageLiftTarget
    let height: CGFloat?

    @ScaledMetric(relativeTo: .subheadline) private var lineHeight = TranscriptBubbleMetrics.lineHeight
    @ScaledMetric(relativeTo: .subheadline) private var denseLineHeight = TranscriptBubbleMetrics.denseLineHeight

    var body: some View {
        content
            .frame(height: height, alignment: .top)
            .clipShape(shape)
            .shadow(color: .black.opacity(0.18), radius: 18, y: 8)
            .environment(\.denseTranscript, target.style.isDense)
            .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var content: some View {
        switch target.layout {
        case .agentBubble:
            MessageBubble(blocks: target.message.richBlocks, tone: .agent)
        case .personBubble(let tone):
            MessageBubble(blocks: target.message.richBlocks, tone: tone)
        case .prose:
            RichMessageContentView(blocks: target.message.richBlocks)
                .environment(\.richMessageLineHeight, target.style.isDense ? .denseBody : .assistantProse)
                .padding(.vertical, Self.proseInset.height)
                .padding(.horizontal, Self.proseInset.width)
                .background(HausPlatformColor.card)
        }
    }

    private var shape: RoundedRectangle {
        switch target.layout {
        case .agentBubble, .personBubble:
            MessageBubble.shape(radius: TranscriptBubbleMetrics.radius(
                lineHeight: target.style.isDense ? denseLineHeight : lineHeight
            ))
        case .prose:
            RoundedRectangle.haus(HausRadius.large)
        }
    }

    /// Prose has no bubble of its own, so its card reaches past the words.
    static let proseInset = CGSize(width: 14, height: 12)

    /// The frame the lifted shape takes for a message whose liftable view
    /// reported `frame`.
    static func outset(_ frame: CGRect, layout: MessageRowLayout) -> CGRect {
        layout == .prose ? frame.insetBy(dx: -proseInset.width, dy: -proseInset.height) : frame
    }
}
