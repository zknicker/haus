import Foundation
import HausModels
import SwiftUI

/// A message the reader sent the Task that its agent has not answered yet,
/// and where it stands: on its way to Server, taken into the running turn,
/// or queued for the next one.
public struct TaskPaneSteer: Identifiable, Hashable, Sendable {
    public enum State: Hashable, Sendable {
        case sending
        case steering
        case queued

        public var label: String {
            switch self {
            case .sending: "Sending"
            case .steering: "Steering"
            case .queued: "Queued"
            }
        }
    }

    public let id: String
    public let author: MessageAuthorPresentation
    public let text: String
    public let sentAt: Date
    public let state: State

    public init(id: String, author: MessageAuthorPresentation, text: String, sentAt: Date, state: State) {
        self.id = id
        self.author = author
        self.text = text
        self.sentAt = sentAt
        self.state = state
    }
}

/// One message in the Task's chat, as the pane reads its recent history.
public struct TaskPaneMessage: Sendable {
    public let id: String
    public let author: MessageAuthorPresentation?
    public let isAgent: Bool
    public let content: String
    public let createdAt: Date
    public let isSending: Bool

    public init(id: String, author: MessageAuthorPresentation?, isAgent: Bool, content: String, createdAt: Date, isSending: Bool) {
        self.id = id
        self.author = author
        self.isAgent = isAgent
        self.content = content
        self.createdAt = createdAt
        self.isSending = isSending
    }
}

public enum TaskPaneSteers {
    /// The people's messages after the agent's last, oldest first. A working
    /// Task takes them into its turn; any other waits to run them.
    public static func unanswered(_ messages: [TaskPaneMessage], status: TaskActivityStatus?) -> [TaskPaneSteer] {
        let ordered = messages.sorted { $0.createdAt < $1.createdAt }
        let afterAgent = ordered.lastIndex(where: \.isAgent).map { ordered.index(after: $0) } ?? ordered.startIndex
        return ordered[afterAgent...].compactMap { message in
            guard let author = message.author else { return nil }
            return TaskPaneSteer(
                id: message.id,
                author: author,
                text: RichMessageParser.oneLinePreview(message.content),
                sentAt: message.createdAt,
                state: message.isSending ? .sending : status == .working ? .steering : .queued
            )
        }
    }

    /// Less what a turn that started after a steer already took up: a turn
    /// that ran on it, even one that failed, answered it.
    static func pending(_ steers: [TaskPaneSteer], lastTurnStart: Date?) -> [TaskPaneSteer] {
        guard let lastTurnStart else { return steers }
        return steers.filter { $0.state == .sending || $0.sentAt > lastTurnStart }
    }
}

/// The steers over the Task's turns: the reader sees what they sent landed.
struct TaskPaneSteerRows: View {
    let steers: [TaskPaneSteer]

    @ScaledMetric(relativeTo: .footnote) private var avatar = HausDensity.metaAvatar

    var body: some View {
        if !steers.isEmpty {
            TimelineView(.periodic(from: .now, by: 60)) { context in
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(steers) { steer in
                        row(steer, now: context.date)
                    }
                }
            }
            .padding(.bottom, 12)
        }
    }

    private func row(_ steer: TaskPaneSteer, now: Date) -> some View {
        HStack(spacing: 8) {
            AvatarView(name: steer.author.name, url: steer.author.avatarURL, size: avatar)
            Text(steer.text)
                .hausFont(.denseListTitle)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(steer.state.label)
                .hausFont(.denseBadge)
                .foregroundStyle(steer.state == .queued ? HausPlatformColor.mutedInk : HausPlatformColor.accentInk)
            Text(HausCompactRelativeTime.label(for: steer.sentAt, now: now))
                .hausFont(.denseMetadata)
                .foregroundStyle(HausPlatformColor.faintInk)
                .monospacedDigit()
        }
        .padding(.horizontal, 12)
        .frame(minHeight: HausDensity.hitTarget)
        .background(DenseCardSurface())
        .accessibilityElement(children: .combine)
    }
}
