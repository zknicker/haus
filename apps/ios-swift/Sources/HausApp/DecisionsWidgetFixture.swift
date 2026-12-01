#if DEBUG
import Foundation
import HausModels
import HausUI
import OSLog
import WidgetKit

/// Writes the Decisions fixture for the Decisions widget prototype under the
/// widget fixture flag (`HAUS_WIDGET_FIXTURE=1`).
enum DecisionsWidgetFixture {
    static func writeIfRequested(now: Date = .now) {
        guard WidgetFixture.isRequested, let store = DecisionsSnapshotStore.appGroup else { return }
        let open = DecisionsFixture.open(now: now)
        let working = DecisionsFixture.working(now: now)
        let snapshot = DecisionsSnapshot(
            serverID: "srv_widget_fixture",
            openCount: open.count,
            inProgressCount: working.count,
            answeredTodayCount: 3,
            decisions: open.map(card),
            inProgress: working.map(card)
        )
        do {
            try store.save(snapshot, avatars: avatars())
            WidgetCenter.shared.reloadTimelines(ofKind: DecisionsSnapshot.kind)
        } catch {
            logger.error("Writing the Decisions fixture failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private static func card(_ work: DecisionWork) -> DecisionCard {
        DecisionCard(
            id: work.id,
            captainID: work.author.captainID,
            asker: work.author.label,
            avatarFile: "\(work.author.captainName.lowercased()).png",
            question: work.title,
            evidence: "",
            options: [],
            recommended: 0,
            isUrgent: false,
            createdAt: work.startedAt
        )
    }

    private static func card(_ decision: DecisionPresentation) -> DecisionCard {
        DecisionCard(
            id: decision.id,
            captainID: decision.author.captainID,
            asker: decision.author.label,
            avatarFile: "\(decision.author.captainName.lowercased()).png",
            question: decision.question,
            evidence: decision.evidence.first ?? "",
            options: decision.options.map(\.title),
            recommended: decision.options.firstIndex(where: \.isRecommended) ?? 0,
            isUrgent: decision.priority == .urgent,
            due: decision.priority == .urgent ? "Due tonight" : nil,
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
