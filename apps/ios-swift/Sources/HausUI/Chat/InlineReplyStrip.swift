import SwiftUI

/// The stream's inline-reply line, after the desktop App's `InlineReplyPreview`:
/// one 20 pt line at the body column, with an elbow climbing from the author's
/// avatar to the parent author's 14 pt mark, their name and a one-line excerpt.
/// Tapping it reveals the parent.
struct InlineReplyStrip: View {
    let reference: MessageReplyReferencePresentation
    let avatarSize: CGFloat
    let onOpen: () -> Void

    @ScaledMetric(relativeTo: .caption) private var height = HausDensity.quoteHeight
    @ScaledMetric(relativeTo: .caption) private var markSize = HausDensity.quoteAvatar
    @ScaledMetric(relativeTo: .caption) private var maxWidth = HausDensity.quoteMaxWidth

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 0) {
                StreamReplyElbow(avatarCenter: avatarSize / 2)
                    .frame(width: avatarSize + HausDensity.messageAvatarGap)
                HStack(spacing: 6) {
                    MessageAuthorAvatar(author: reference.author, size: markSize, showsPresence: false)
                    Text(reference.author.name)
                        .hausFont(.denseQuoteAuthor)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .layoutPriority(1)
                    Text(reference.excerpt)
                        .hausFont(.denseQuote)
                        .foregroundStyle(HausPlatformColor.faintInk)
                }
                .lineLimit(1)
                .frame(maxWidth: maxWidth, alignment: .leading)
                Spacer(minLength: 0)
            }
            .frame(minHeight: height)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Jump to \(reference.author.name)'s message: \(reference.excerpt)")
    }
}

/// The rounded corner from the author's avatar up to the reply's mark,
/// stopping a few points short of both, as the desktop App draws it.
private struct StreamReplyElbow: View {
    let avatarCenter: CGFloat

    private static let radius: CGFloat = 6
    private static let markClearance: CGFloat = 3

    var body: some View {
        GeometryReader { geometry in
            let midY = geometry.size.height / 2
            Path { path in
                path.move(to: CGPoint(x: avatarCenter, y: geometry.size.height + 3))
                path.addLine(to: CGPoint(x: avatarCenter, y: midY + Self.radius))
                path.addQuadCurve(
                    to: CGPoint(x: avatarCenter + Self.radius, y: midY),
                    control: CGPoint(x: avatarCenter, y: midY)
                )
                path.addLine(to: CGPoint(x: geometry.size.width - Self.markClearance, y: midY))
            }
            .stroke(HausPlatformColor.separator, style: StrokeStyle(lineWidth: 1.5, lineCap: .round))
        }
        .accessibilityHidden(true)
    }
}
