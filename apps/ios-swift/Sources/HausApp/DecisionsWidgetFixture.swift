#if DEBUG
import Foundation
import HausModels
import HausUI
import OSLog
import WidgetKit

/// Writes the Decisions fixture for the Decisions widget prototype under the
/// widget fixture flag (`HAUS_WIDGET_FIXTURE=1`). Adding
/// `HAUS_WIDGET_FIXTURE_EMPTY=1` writes no open Decisions, for the empty state.
enum DecisionsWidgetFixture {
    static func writeIfRequested(now: Date = .now) {
        guard WidgetFixture.isRequested, let store = DecisionsSnapshotStore.appGroup else { return }
        let isEmpty = ProcessInfo.processInfo.environment["HAUS_WIDGET_FIXTURE_EMPTY"] == "1"
        let open = isEmpty ? [] : DecisionsFixture.open(now: now)
        let snapshot = DecisionsSnapshot(serverID: "srv_widget_fixture", decisions: open.map(card))
        do {
            try store.save(snapshot, avatars: avatars())
            WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
        } catch {
            logger.error("Writing the Decisions fixture failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private static func card(_ decision: DecisionPresentation) -> DecisionCard {
        DecisionCard(
            id: decision.id,
            captainID: decision.author.captainID,
            asker: decision.author.label,
            avatarFile: "\(decision.author.captainName.lowercased()).png",
            question: decision.question,
            due: decision.due?.label,
            isPastDue: decision.due?.isPast ?? false,
            isCrew: decision.author.isCrew,
            createdAt: decision.createdAt
        )
    }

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
