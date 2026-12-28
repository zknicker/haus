import HausModels
import SwiftUI

/// Links under a message to what it led a Captain to send, one per chat.
struct ChannelPostLinks: View {
    let posts: [MessageChannelPost]
    var alignment = HorizontalAlignment.trailing

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { links }
            VStack(alignment: alignment, spacing: 0) { links }
        }
        .padding(.horizontal, TranscriptBubbleMetrics.horizontalPadding)
    }

    private var links: some View {
        ForEach(Self.firstPerChannel(posts), id: \.chatID) { post in
            Button {
                InAppReferenceRoutes.openMessage?(
                    MessageReferenceTarget(chatID: post.chatID, messageID: post.messageID)
                )
            } label: {
                HStack(spacing: 4) {
                    HausIcon(.sentTo, size: 12)
                        .rotationEffect(.degrees(90))
                        .scaleEffect(y: -1)
                        .accessibilityHidden(true)
                    Text(post.captain == nil ? "#\(post.channelName)" : post.channelName)
                        .lineLimit(1)
                }
                .hausFont(.denseMetadataRole)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .contentShape(.rect.inset(by: -8))
            }
            .buttonStyle(.pressable)
            .accessibilityLabel("Sent to \(post.channelName)")
        }
    }

    nonisolated static func firstPerChannel(_ posts: [MessageChannelPost]) -> [MessageChannelPost] {
        var seen = Set<String>()
        return posts.filter { seen.insert($0.chatID).inserted }
    }
}
