import Foundation
import HausModels
import OSLog

/// The icon and push notifications share the cross-Server unread count.
/// Task events can change that count without reloading the Chat list.
extension HausStore {
    /// Reads the cross-Server unread-Chat count. A failed read keeps the
    /// previous badge and is logged; a stale badge is honest, a cleared one
    /// is not.
    func refreshIconBadge() async {
        do {
            let unread: UnreadChatCount = try await client.query("chat.unreadChatCount")
            if iconBadgeCount != unread.count { iconBadgeCount = unread.count }
        } catch {
            Self.logger.error("Loading the unread chat count failed: \(error.localizedDescription, privacy: .public)")
        }
    }
}
