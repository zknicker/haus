import Foundation
import HausModels
import OSLog
import WidgetKit

/// A Debug-only My Tasks snapshot, so the widget gallery shows real content
/// without a signed-in app. Launch with `HAUS_WIDGET_FIXTURE=1` in the
/// environment (`SIMCTL_CHILD_HAUS_WIDGET_FIXTURE=1` through `simctl launch`)
/// or the `--haus-widget-fixture` argument. While it is on, the signed-in
/// writer stands down so it cannot replace the fixture.
enum WidgetFixture {
    static var isRequested: Bool {
        #if DEBUG
        ProcessInfo.processInfo.environment["HAUS_WIDGET_FIXTURE"] == "1"
            || ProcessInfo.processInfo.arguments.contains("--haus-widget-fixture")
        #else
        false
        #endif
    }

    #if DEBUG
    /// Writes nine Tasks across every status, led by the demo Server's seeded
    /// Captains (their avatars ship in Debug builds only), a monogram Captain,
    /// and a person.
    static func writeIfRequested(now: Date = .now) async {
        guard isRequested, let store = WidgetSnapshotStore.appGroup else { return }
        let blippy = captain("agent_blippy", "Blippy", avatar: "blippy.png")
        let tiny = captain("agent_tiny", "Tiny", avatar: "tiny.png")
        let cove = captain("agent_cove", "Cove", avatar: nil)
        let compass = captain("agent_compass", "Compass", avatar: nil)
        let owner = WidgetTaskLead(kind: .person, id: "user_owner", name: "Owner", avatarFile: "owner.jpg")
        let rows: [(String, TaskActivity, Bool, Int, WidgetTaskLead)] = [
            ("Approve the migration plan", .working, true, 3, blippy),
            ("Pick a checkout copy variant", .idle, true, 18, tiny),
            ("Fix flaky upload e2e", .working, false, 12, cove),
            ("Draft Q4 release notes", .working, false, 6, compass),
            ("Profile sidebar render cost", .working, false, 41, owner),
            ("Rebuild snapshot cache", .failed, false, 60, blippy),
            ("Watch checks on #412", .waiting, false, 120, cove),
            ("Summarize Friday's feedback", .idle, false, 180, tiny),
            ("Tidy the release checklist", .idle, false, 1_440, compass),
        ]
        let leads = Dictionary(uniqueKeysWithValues: rows.enumerated().map { ("fixture_\($0.offset)", $0.element.4) })
        let tasks = rows.enumerated().map { index, row in
            task("fixture_\(index)", title: row.0, activity: row.1, needsYou: row.2, minutesAgo: row.3, now: now)
        }
        let snapshot = WidgetSnapshot.myTasks(tasks, serverID: "srv_widget_fixture") { leads[$0.id] ?? owner }
        do {
            try await store.save(snapshot, avatars: avatars(), write: store.startWrite(), writtenAt: now)
            WidgetCenter.shared.reloadTimelines(ofKind: WidgetSnapshot.myTasksKind)
        } catch {
            logger.error("Writing the widget fixture failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    private static func captain(_ id: String, _ name: String, avatar: String?) -> WidgetTaskLead {
        WidgetTaskLead(kind: .captain, id: id, name: name, avatarFile: avatar)
    }

    private static func task(
        _ id: String,
        title: String,
        activity: TaskActivity,
        needsYou: Bool,
        minutesAgo: Int,
        now: Date
    ) -> TaskRecord {
        let createdAt = now.addingTimeInterval(TimeInterval(-minutesAgo * 60))
        return TaskRecord(
            id: id,
            shortID: id,
            title: title,
            activity: activity,
            needsYou: needsYou,
            followed: true,
            projectID: "project_fixture",
            serverID: "srv_widget_fixture",
            version: 1,
            createdAt: createdAt,
            updatedAt: createdAt,
            createdBy: .user(userID: "user_owner")
        )
    }

    /// The seeded avatars the Debug build copies into `WidgetFixtureAvatars`.
    private static func avatars() -> [String: Data] {
        let files = ["blippy.png", "tiny.png", "owner.jpg"]
        return files.reduce(into: [:]) { avatars, file in
            let name = (file as NSString).deletingPathExtension
            let ext = (file as NSString).pathExtension
            guard let url = Bundle.main.url(forResource: name, withExtension: ext, subdirectory: "WidgetFixtureAvatars"),
                  let data = try? Data(contentsOf: url)
            else {
                logger.error("Widget fixture avatar \(file, privacy: .public) is not in the bundle")
                return
            }
            avatars[file] = data
        }
    }

    private static let logger = Logger(subsystem: "chat.haus.ios", category: "widget-fixture")
    #endif
}
