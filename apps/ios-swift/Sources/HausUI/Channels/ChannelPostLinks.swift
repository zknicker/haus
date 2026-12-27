import HausModels
import SwiftUI

/// Links under a message to the channel posts it led to, one per channel.
struct ChannelPostLinks: View {
    let posts: [MessageChannelPost]

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { links }
            VStack(alignment: .trailing, spacing: 0) { links }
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
                Text("#\(post.channelName)")
                    .hausFont(.denseMetadataRole)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(1)
                    .contentShape(.rect.inset(by: -8))
            }
            .buttonStyle(.plain)
        }
    }

    nonisolated static func firstPerChannel(_ posts: [MessageChannelPost]) -> [MessageChannelPost] {
        var seen = Set<String>()
        return posts.filter { seen.insert($0.chatID).inserted }
    }
}
