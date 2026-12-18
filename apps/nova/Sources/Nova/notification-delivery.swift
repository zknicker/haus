import AppKit
import NovaClient
import UserNotifications

/// Where Nova hands a finished notification. The system boundary is the only code that talks to
/// macOS; comparisons substitute `RecordingDelivery` so no real alert or permission prompt appears.
@MainActor protocol NotificationDelivery: AnyObject {
    var opened: (MessageAlert) -> Void { get set }
    func authorize() async -> Bool
    func deliver(_ alert: MessageAlert)
}

@MainActor final class SystemDelivery: NSObject, NotificationDelivery, UNUserNotificationCenterDelegate {
    var opened: (MessageAlert) -> Void = { _ in }
    nonisolated private static let alertKey = "haus.alert"

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func authorize() async -> Bool {
        await withCheckedContinuation { continuation in
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, error in
                if let error { print("Notification permission failed", error.localizedDescription) }
                continuation.resume(returning: granted)
            }
        }
    }

    func deliver(_ alert: MessageAlert) {
        let content = UNMutableNotificationContent()
        content.title = alert.title
        content.body = alert.body
        content.threadIdentifier = alert.chatID
        content.sound = .default
        do {
            let payload = try JSONEncoder().encode(alert)
            content.userInfo = [Self.alertKey: payload]
        } catch {
            print("Notification payload failed", error.localizedDescription)
            return
        }
        // One live notification per chat, like the App's `tag: chatId`.
        let request = UNNotificationRequest(identifier: alert.chatID, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request) { error in
            if let error { print("Notification delivery failed", error.localizedDescription) }
        }
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse
    ) async {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
            let data = response.notification.request.content.userInfo[Self.alertKey] as? Data
        else { return }
        do {
            let alert = try JSONDecoder().decode(MessageAlert.self, from: data)
            await MainActor.run { self.opened(alert) }
        } catch {
            print("Notification response unreadable", error.localizedDescription)
        }
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions { [] }
}

/// The comparison boundary. It records what would reach macOS and replays a click through the
/// same `opened` path the system response uses. It cannot prove banner rendering, sounds,
/// Notification Center grouping, the permission sheet, or System Settings state.
@MainActor final class RecordingDelivery: NotificationDelivery {
    var opened: (MessageAlert) -> Void = { _ in }
    private(set) var delivered: [MessageAlert] = []
    private(set) var authorizationRequests = 0

    func authorize() async -> Bool {
        authorizationRequests += 1
        return true
    }

    func deliver(_ alert: MessageAlert) { delivered.append(alert) }

    func click(_ alert: MessageAlert) {
        guard delivered.contains(alert) else { return }
        opened(alert)
    }
}
