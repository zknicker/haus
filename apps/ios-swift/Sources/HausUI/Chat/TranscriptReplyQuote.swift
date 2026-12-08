import SwiftUI

/// What leads a reply, Messenger-style (desktop's `InlineReplyQuote`): a muted
/// caption ("You replied to Blippy") over a faded copy of the parent with no
/// fill, a hairline edge and the bubble's radius, at most 70% of the bubble's
/// measure and two lines. The reply's bubble overlaps it from below. Tapping
/// either reveals the parent.
struct TranscriptReplyQuote: View {
    let reference: MessageReplyReferencePresentation
    let author: MessageAuthorPresentation
    let edge: HorizontalEdge
    let radius: CGFloat
    let onOpen: () -> Void

    @Environment(\.displayScale) private var displayScale

    /// How far the reply's bubble rides up over the quote.
    static let overlap: CGFloat = 6
    static let widthFraction = TranscriptBubbleMetrics.widthFraction * 0.7

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: edge == .trailing ? .trailing : .leading, spacing: 2) {
                Label(Self.caption(author: author, parent: reference.author), systemImage: "arrowshape.turn.up.left")
                    .labelStyle(QuoteCaptionLabelStyle())
                    .hausFont(.denseMetadataRole)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(1)
                    .padding(.horizontal, TranscriptBubbleMetrics.horizontalPadding)
                TranscriptBubbleColumn(edge: edge, fraction: Self.widthFraction) {
                    Text(reference.excerpt)
                        .hausFont(.metadata)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                        .padding(.horizontal, TranscriptBubbleMetrics.horizontalPadding)
                        .padding(.top, TranscriptBubbleMetrics.verticalPadding)
                        .padding(.bottom, TranscriptBubbleMetrics.verticalPadding + Self.overlap)
                        .overlay {
                            MessageBubble.shape(radius: radius)
                                .strokeBorder(
                                    HausPlatformColor.separator,
                                    lineWidth: HausPlatformColor.hairlineWidth(displayScale: displayScale)
                                )
                        }
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Jump to \(reference.author.name)'s message: \(reference.excerpt)")
    }

    /// Who replied to whom, with the viewer as "You" and "you".
    static func caption(author: MessageAuthorPresentation, parent: MessageAuthorPresentation) -> String {
        let subject = author.isViewer ? "You" : author.name
        let object = parent.isViewer ? (author.isViewer ? "yourself" : "you") : parent.name
        return "\(subject) replied to \(object)"
    }
}

private struct QuoteCaptionLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 4) {
            configuration.icon.imageScale(.small)
            configuration.title
        }
    }
}
