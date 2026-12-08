import SwiftUI

/// The reply being composed, leading the composer's card as the desktop
/// composer carries it inside its input: "Replying to Name" over a one-line
/// quote of the message, with the cancel control. It sits on the card's own
/// opaque surface, so the transcript never shows through it.
struct InlineReplyComposerReference: View {
    let reference: MessageReplyReferencePresentation
    let onCancel: () -> Void

    @Environment(\.isDenseDetail) private var isDense

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Replying to \(authorName)")
                    .denseAware(isDense, dense: .denseQuote, regular: .subheadline)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                Text(reference.excerpt)
                    .denseAware(isDense, dense: .denseQuote, regular: .footnote)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .padding(.leading, 8)
                    .overlay(alignment: .leading) {
                        Rectangle()
                            .fill(HausPlatformColor.separator)
                            .frame(width: 2)
                    }
            }
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Replying to \(reference.author.name): \(reference.excerpt)")
            Button(action: onCancel) {
                Image(systemName: "xmark")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(width: 28, height: 28)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cancel reply")
        }
    }

    private var authorName: Text {
        Text(reference.author.name)
            .fontWeight(.semibold)
            .foregroundStyle(HausPlatformColor.label)
    }
}

