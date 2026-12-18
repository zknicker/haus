import Foundation
import HausModels

/// Why a new message notifies the viewer, mirroring `messageNotificationReason` in `@haus/api`.
package enum MessageAlertReason: String, Codable, Sendable {
    case dm, mention, reply, subscribed
}

/// One system notification for a message the viewer did not write.
package struct MessageAlert: Codable, Sendable, Equatable {
    package let serverID, chatID, messageID: String
    package let taskID: String?
    package let reason: MessageAlertReason
    package let title, body: String
    package var destination: Destination { taskID.map(Destination.task) ?? .chat(chatID) }
}

/// The process-wide notification gate. Every window's Conversation offers each live message here,
/// so a message seen by two windows, or replayed after a reconnect, notifies at most once.
@MainActor package final class MessageNotifier {
    package var isEnabled: () -> Bool = { false }
    package var isBackground: () -> Bool = { false }
    package var deliver: (MessageAlert) -> Void = { _ in }
    private var seen: Set<String> = []
    private var order: [String] = []
    private var readThrough: [String: Int] = [:]
    private static let remembered = 500

    package init() {}

    var canNotify: Bool { isEnabled() && isBackground() }

    func claim(_ messageID: String) -> Bool {
        guard seen.insert(messageID).inserted else { return false }
        order.append(messageID)
        if order.count > Self.remembered { seen.remove(order.removeFirst()) }
        return true
    }

    func read(chatID: String, sequence: Int) {
        readThrough[chatID] = max(readThrough[chatID] ?? 0, sequence)
    }

    func isRead(chatID: String, sequence: Int) -> Bool {
        (readThrough[chatID] ?? 0) >= sequence
    }
}

/// `chat.onMessageCreated`. The addressing facts decode separately so a payload without them
/// still refreshes the transcript; notifications for it are reported as unavailable.
struct MessageCreated: Decodable, Sendable {
    let serverID, chatID, messageID: String
    let sequence: Int
    let taskID: String?
    let facts: MessageAlertFacts?

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        serverID = try container.decode(String.self, forKey: .serverID)
        chatID = try container.decode(String.self, forKey: .chatID)
        messageID = try container.decode(String.self, forKey: .messageID)
        sequence = try container.decode(Int.self, forKey: .sequence)
        taskID = try container.decodeIfPresent(String.self, forKey: .taskID)
        do { facts = try MessageAlertFacts(from: decoder) } catch {
            print("Message notification facts are unreadable", error.localizedDescription)
            facts = nil
        }
    }

    private enum CodingKeys: String, CodingKey {
        case serverID = "serverId", chatID = "chatId", messageID = "messageId", sequence, taskID = "taskId"
    }
}

struct MessageAlertFacts: Decodable, Sendable {
    enum Kind: String, Decodable, Sendable { case channel, dm, captain }

    let authorUserID: String?
    let kind: Kind
    let mentionedUserIDs: [String]
    let replyToAuthorUserID: String?
    let taskOriginAuthorUserID: String?

    func reason(for viewerID: String, subscribed: Bool) -> MessageAlertReason? {
        if authorUserID == viewerID { return nil }
        if kind == .dm { return .dm }
        if mentionedUserIDs.contains(viewerID) { return .mention }
        if replyToAuthorUserID == viewerID || taskOriginAuthorUserID == viewerID { return .reply }
        return kind == .captain && subscribed ? .subscribed : nil
    }

    private enum CodingKeys: String, CodingKey {
        case authorUserID = "authorUserId", kind = "conversationKind", mentionedUserIDs = "mentionedUserIds"
        case replyToAuthorUserID = "replyToAuthorUserId", taskOriginAuthorUserID = "taskOriginAuthorUserId"
    }
}

/// The single-line notification body, matching the App's `messagePreviewLine` for text content.
enum MessagePreview {
    static func line(_ content: String) -> String {
        rules.reduce(content) { text, rule in
            text.replacingOccurrences(of: rule.0, with: rule.1, options: .regularExpression)
        }.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static let rules = [
        (#"(?<!\\)\[([^\]\n]+)\]\([^)\n]+\)"#, "$1"),
        (#"(?m)^[\t ]*(?:#{1,6}|[*+-])[\t ]+"#, ""),
        (#"(?<!\\)(?:\*\*|__|`)"#, ""),
        (#"\\([!-/:-@\[-`{-~])"#, "$1"),
        (#"\s+"#, " "),
    ]
}
