#if DEBUG
import Foundation
import HausModels
import OSLog
import WidgetKit

/// A Debug-only Decisions snapshot, so the widget gallery shows real content
/// without a signed-in app: five open Decisions from the demo Server's
/// Captains under the widget fixture flag (`HAUS_WIDGET_FIXTURE=1`). Adding
/// `HAUS_WIDGET_FIXTURE_EMPTY=1` writes none, for the empty state. While the
/// fixture is on, the signed-in writer stands down.
enum DecisionsWidgetFixture {
    static func writeIfRequested(now: Date = .now) async {
        guard WidgetFixture.isRequested, let store = DecisionsSnapshotStore.appGroup else { return }
        let isEmpty = ProcessInfo.processInfo.environment["HAUS_WIDGET_FIXTURE_EMPTY"] == "1"
        let snapshot = DecisionsSnapshot(serverID: "srv_widget_fixture", decisions: isEmpty ? [] : cards(now: now))
        do {
            try await store.save(snapshot, avatars: avatars(), write: store.startWrite())
            WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
        } catch {
            logger.error("Writing the Decisions fixture failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private static func cards(now: Date) -> [DecisionCard] {
        func ago(_ minutes: Double) -> Date { now.addingTimeInterval(-minutes * 60) }
        return [
            card("dcs_nurse", tiny, "Pause \"nurse life\" for good?", due: "Past due", isPastDue: true, at: ago(26 * 60)),
            card("dcs_hoodie", blippy, "Which hoodie should I list?", at: ago(360)),
            card("dcs_budget", tiny, "Raise Monday's ad budget to $90?", at: ago(120)),
            card("dcs_tax", blippy, "Found it and fixed it. Merge it?", isCrew: true, at: ago(52)),
            card("dcs_cyber", blippy, "Join Etsy Cyber Specials before midnight?", due: "Due tonight", at: ago(24)),
        ]
    }

    private static let blippy = ("agent_blippy", "Blippy", "blippy.png")
    private static let tiny = ("agent_tiny", "Tiny", "tiny.png")

    private static func card(
        _ id: String,
        _ captain: (String, String, String),
        _ question: String,
        due: String? = nil,
        isPastDue: Bool = false,
        isCrew: Bool = false,
        at createdAt: Date
    ) -> DecisionCard {
        DecisionCard(
            id: id,
            captainID: captain.0,
            asker: isCrew ? "\(captain.1)'s crew" : captain.1,
            avatarFile: captain.2,
            question: question,
            due: due,
            isPastDue: isPastDue,
            isCrew: isCrew,
            createdAt: createdAt
        )
    }

    /// The seeded avatars the Debug build copies into `WidgetFixtureAvatars`.
    private static func avatars() -> [String: Data] {
        ["blippy", "tiny"].reduce(into: [:]) { avatars, name in
            guard let url = Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "WidgetFixtureAvatars"),
                  let data = try? Data(contentsOf: url)
            else {
                logger.error("Decisions fixture avatar \(name, privacy: .public) is not in the bundle")
                return
            }
            avatars["\(name).png"] = data
        }
    }

    private static let logger = Logger(subsystem: "chat.haus.ios", category: "decisions-widget-fixture")
}
#endif
