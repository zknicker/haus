import Foundation
import HausModels
import UIKit
import WidgetKit

/// What one moment of the widget draws: the snapshot the app last wrote and
/// the faces it saved, or nothing to show because no one is signed in.
struct MyTasksEntry: TimelineEntry {
    enum State {
        case signedOut
        case tasks(WidgetSnapshot, faces: [String: UIImage])
    }

    let date: Date
    let state: State
}

/// Reads the snapshot the app wrote to the App Group; never the network.
/// The app reloads the timeline when it writes. Between writes, entries
/// fall on the instants a row's age label changes, so "3m" becomes "4m"
/// without a reload.
struct MyTasksTimeline: TimelineProvider {
    /// Entries one timeline carries; ages past the last one ask for a reload.
    static let entryLimit = 60

    func placeholder(in context: Context) -> MyTasksEntry {
        MyTasksEntry(date: .now, state: .tasks(MyTasksSample.snapshot(now: .now), faces: [:]))
    }

    func getSnapshot(in context: Context, completion: @escaping (MyTasksEntry) -> Void) {
        let now = Date.now
        let state = Self.loadState()
        guard context.isPreview, case .signedOut = state else {
            completion(MyTasksEntry(date: now, state: state))
            return
        }
        completion(placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MyTasksEntry>) -> Void) {
        let now = Date.now
        let state = Self.loadState()
        guard case let .tasks(snapshot, _) = state else {
            completion(Timeline(entries: [MyTasksEntry(date: now, state: state)], policy: .never))
            return
        }
        var dates = [now]
        while dates.count < Self.entryLimit, let next = Self.nextAgeChange(snapshot, after: dates[dates.count - 1]) {
            dates.append(next)
        }
        let settled = Self.nextAgeChange(snapshot, after: dates[dates.count - 1]) == nil
        completion(Timeline(
            entries: dates.map { MyTasksEntry(date: $0, state: state) },
            policy: settled ? .never : .atEnd
        ))
    }

    private static func loadState() -> MyTasksEntry.State {
        guard let store = WidgetSnapshotStore.appGroup(), let snapshot = store.load() else { return .signedOut }
        let faces = snapshot.avatarFiles.reduce(into: [String: UIImage]()) { faces, file in
            faces[file] = UIImage(contentsOfFile: store.avatarURL(file).path)
        }
        return .tasks(snapshot, faces: faces)
    }

    private static func nextAgeChange(_ snapshot: WidgetSnapshot, after date: Date) -> Date? {
        snapshot.rows.compactMap { HausCompactRelativeTime.nextChange(for: $0.createdAt, after: date) }.min()
    }
}

/// The gallery's stand-in before the app has written a snapshot.
enum MyTasksSample {
    static func snapshot(now: Date) -> WidgetSnapshot {
        let rows: [(String, TaskActivity, Bool, Int, String)] = [
            ("Approve the migration plan", .working, true, 3, "Blippy"),
            ("Fix flaky upload e2e", .working, false, 12, "Tiny"),
            ("Draft Q4 release notes", .working, false, 26, "Cove"),
            ("Watch checks on #412", .waiting, false, 120, "Blippy"),
            ("Tidy the release checklist", .idle, false, 1_440, "Tiny"),
        ]
        return WidgetSnapshot(
            serverID: "sample",
            activeCount: rows.count,
            workingCount: 3,
            rows: rows.enumerated().map { index, row in
                let createdAt = now.addingTimeInterval(TimeInterval(-row.3 * 60))
                return WidgetTaskRow(
                    id: "sample_\(index)",
                    shortID: "sample\(index)",
                    title: row.0,
                    activity: row.1,
                    needsYou: row.2,
                    createdAt: createdAt,
                    updatedAt: createdAt,
                    lead: WidgetTaskLead(kind: .captain, id: "sample_\(row.4)", name: row.4, avatarFile: nil)
                )
            }
        )
    }
}
