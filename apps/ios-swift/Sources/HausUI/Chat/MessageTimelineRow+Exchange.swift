import SwiftUI

extension MessageTimelineRow {
    /// One message of an open exchange between two Captains. At accessibility
    /// sizes the words take the whole width, under the face and name.
    @ViewBuilder
    var exchangeRow: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 10) {
                    exchangeAvatar
                    exchangeName
                }
                exchangeBody
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(alignment: .top, spacing: 10) {
                exchangeAvatar
                VStack(alignment: .leading, spacing: 4) {
                    exchangeName
                    exchangeBody
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var exchangeAvatar: some View {
        CaptainAvatarMark(name: message.author.name, url: message.author.avatarURL, side: exchangeFace)
            .accessibilityHidden(true)
    }

    private var exchangeName: some View {
        Text(message.author.name)
            .hausFont(.captainExchangeAuthor)
            .foregroundStyle(TranscriptTint.nameInk(message.author.tint).color)
            .accessibilityHidden(true)
    }

    @ViewBuilder
    private var exchangeBody: some View {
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

extension HausTextRole {
    static let captainExchangeAuthor = HausTextRole(size: HausDesignTokens.textSM, weight: .semibold, textStyle: .footnote)
}
