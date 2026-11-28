import SwiftUI

/// The stream row at regular width: a 24 pt avatar, the author and time on
/// one baseline, then the body, with every author flush left.
extension MessageTimelineRow {
    var streamRow: some View {
        VStack(alignment: .leading, spacing: 4) {
            streamLead
            HStack(alignment: .top, spacing: HausDensity.messageAvatarGap) {
                if isContinuation {
                    Color.clear.frame(width: streamAvatarSize, height: 1)
                } else {
                    MessageAuthorAvatar(
                        author: message.author,
                        size: streamAvatarSize,
                        showsPresence: message.author.presence == .working
                    )
                }
                VStack(alignment: .leading, spacing: 3) {
                    VStack(alignment: .leading, spacing: 0) {
                        if !isContinuation { streamIdentity }
                        prose
                    }
                    .messageRowAccessibility(message, actions: accessibilityActions)
                    cards(alignment: .leading)
                }
            }
        }
        .environment(\.denseTranscript, true)
        .environment(\.richMessageLineHeight, .denseBody)
    }

    private var streamIdentity: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(message.author.name)
                .hausFont(.denseChatAuthor)
                .foregroundStyle(HausPlatformColor.label)
                .lineLimit(1)
            Text(message.createdAt, format: .dateTime.hour().minute())
                .hausFont(.denseMetadata)
                .monospacedDigit()
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .padding(.top, 3)
    }

    @ViewBuilder
    private var streamLead: some View {
        if let cause = message.cause {
            MessageCauseLine(cause: cause)
                .accessibilityHidden(true)
        } else if showsReplyReference, let inlineReply = message.inlineReply {
            InlineReplyStrip(reference: inlineReply, avatarSize: streamAvatarSize) {
                onOpenInlineReply(inlineReply)
            }
        }
    }
}
