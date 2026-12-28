import SwiftUI

extension MessageTimelineRow {
    /// One message of an open exchange between two Captains.
    var exchangeRow: some View {
        HStack(alignment: .top, spacing: 10) {
            CaptainAvatarMark(name: message.author.name, url: message.author.avatarURL, side: exchangeFace)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(message.author.name)
                    .hausFont(.captainExchangeAuthor)
                    .foregroundStyle(TranscriptTint.nameInk(message.author.tint).color)
                    .accessibilityHidden(true)
                if message.prose.isEmpty {
                    Color.clear
                        .frame(width: 1, height: 1)
                        .messageRowAccessibility(message, actions: accessibilityActions)
                } else {
                    prose
                        .reportsLiftFrame(message.id, to: liftFrames)
                        .environment(\.richMessageLineHeight, style.isDense ? .denseBody : .assistantProse)
                        .messageRowAccessibility(message, actions: accessibilityActions)
                }
                cards(alignment: .leading)
                links(alignment: .leading)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

extension HausTextRole {
    static let captainExchangeAuthor = HausTextRole(size: HausDesignTokens.textSM, weight: .semibold, textStyle: .footnote)
}
