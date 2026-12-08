import SwiftUI

#if os(iOS)

/// The glass capsule over a lifted message: the head of the viewer's
/// frequently used emoji, then the smiley that opens the full picker. An
/// emoji the viewer already stuck on the message sits on a tinted disc, and
/// pressing it takes the reaction back.
struct MessageReactionBar: View {
    let emoji: [String]
    let ownEmoji: Set<String>
    let onReact: (_ emoji: String, _ remove: Bool) -> Void
    let onMore: () -> Void

    @ScaledMetric(relativeTo: .title2) private var cell: CGFloat = 40
    @ScaledMetric(relativeTo: .title2) private var glyph: CGFloat = 26
    @ScaledMetric(relativeTo: .title2) private var moreGlyph: CGFloat = 22

    var body: some View {
        HStack(spacing: 2) {
            ForEach(emoji, id: \.self) { emoji in
                let own = ownEmoji.contains(emoji)
                Button { onReact(emoji, own) } label: {
                    Text(emoji)
                        .font(.system(size: glyph))
                        .frame(width: cell, height: cell)
                        .background {
                            if own { Circle().fill(HausPlatformColor.accent.opacity(0.24)) }
                        }
                }
                .buttonStyle(MessageReactionPressStyle())
                .accessibilityLabel(own ? "Remove \(Self.name(emoji))" : "React with \(Self.name(emoji))")
                .accessibilityAddTraits(own ? .isSelected : [])
            }
            Button(action: onMore) {
                Image(systemName: "face.smiling")
                    .font(.system(size: moreGlyph))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(width: cell, height: cell)
            }
            .buttonStyle(MessageReactionPressStyle())
            .accessibilityLabel("More emoji")
        }
        .padding(5)
        .glassEffect(.regular, in: .capsule)
    }

    static func name(_ emoji: String) -> String {
        EmojiCatalog.shared.entry(for: emoji)?.name ?? emoji
    }
}

/// An emoji swells under the finger, as iMessage's do.
private struct MessageReactionPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 1.25 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
            .contentShape(.circle)
    }
}
#endif
