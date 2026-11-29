import SwiftUI

/// The stream's Task card, after the desktop App's `TaskPreviewBlock`: a
/// nested card with the disc and title, then the message count (none at
/// zero), any unread in accent ink and a chevron, then the latest replies as
/// one line each. With no replies it is one 44 pt row.
struct TaskPreviewCompactLabel: View {
    let task: TaskPreviewPresentation
    let disc: TaskDiscState

    @ScaledMetric(relativeTo: .subheadline) private var height = HausDensity.taskCardHeight
    @ScaledMetric(relativeTo: .subheadline) private var discSize: CGFloat = 14
    @ScaledMetric(relativeTo: .footnote) private var markSize = HausDensity.metaAvatar

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            header
            ForEach(task.recentMessages) { message in
                reply(message)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, task.recentMessages.isEmpty ? 0 : 8)
        .frame(maxWidth: 576, minHeight: height, alignment: .leading)
        .background(DenseCardSurface())
        .contentShape(.rect(cornerRadius: HausDensity.radiusSmall, style: .continuous))
    }

    private var header: some View {
        HStack(spacing: 6) {
            TaskActivityDisc(state: disc, size: discSize, surface: HausPlatformColor.canvas)
            Text(task.title)
                .hausFont(.denseListTitle)
                .foregroundStyle(HausPlatformColor.label)
                .lineLimit(1)
                .layoutPriority(1)
            Spacer(minLength: 8)
            HStack(spacing: 4) {
                if let messages = task.cardMessagesLabel {
                    Text(messages).foregroundStyle(HausPlatformColor.mutedInk)
                }
                if task.cardMessagesLabel != nil, task.unreadLabel != nil {
                    Text("·").foregroundStyle(HausPlatformColor.mutedInk)
                }
                if let unread = task.unreadLabel {
                    Text(unread).foregroundStyle(HausPlatformColor.accentInk)
                }
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
            .hausFont(.denseBadge)
            .monospacedDigit()
            .lineLimit(1)
        }
    }

    private func reply(_ message: TaskMessagePreviewPresentation) -> some View {
        HStack(spacing: 6) {
            MessageAuthorAvatar(author: message.author, size: markSize, showsPresence: false)
            Text(message.author.name)
                .hausFont(.denseQuoteAuthor)
                .foregroundStyle(HausPlatformColor.label)
                .layoutPriority(1)
            Text(RichMessageParser.oneLinePreview(message.content))
                .hausFont(.denseQuote)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(HausCompactRelativeTime.label(for: message.createdAt))
                .hausFont(.denseMetadata)
                .monospacedDigit()
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .lineLimit(1)
    }
}
