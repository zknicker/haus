import HausModels
import SwiftUI
import UIKit
import WidgetKit

/// The Decisions that wait on the person, oldest first (specs/ios-widgets.md).
struct DecisionsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: DecisionsSnapshot.kind, provider: DecisionsTimeline()) { entry in
            DecisionsWidgetView(entry: entry)
        }
        .configurationDisplayName("Decisions")
        .description("What your Captains need you to decide.")
        .supportedFamilies(Self.families)
    }

    private static var families: [WidgetFamily] {
        let families: [WidgetFamily] = [
            .systemSmall, .systemMedium, .systemLarge, .systemExtraLarge,
            .accessoryInline, .accessoryCircular, .accessoryRectangular,
        ]
        guard #available(iOS 27.0, *) else { return families }
        return families + [.systemExtraLargePortrait]
    }
}

struct DecisionsEntry: TimelineEntry {
    let date: Date
    let snapshot: DecisionsSnapshot?
    let faces: [String: UIImage]

    /// No snapshot is what signing out or a lapsed session leaves; an empty one is calm.
    var calmTitle: String {
        snapshot == nil ? "Open Haus to sign in" : "Nothing needs you"
    }

    /// The asking Captain's face, a crew's carrying the working badge.
    func face(_ card: DecisionCard, status: TaskActivityStatus? = nil, side: CGFloat) -> CaptainWidgetFace {
        CaptainWidgetFace(
            captainID: card.captainID,
            name: card.asker,
            image: card.avatarFile.flatMap { faces[$0] },
            status: status ?? (card.isCrew ? .working : nil),
            side: side
        )
    }
}

/// Reads the snapshot the app wrote; ages redraw every fifteen minutes.
struct DecisionsTimeline: TimelineProvider {
    func placeholder(in context: Context) -> DecisionsEntry {
        Self.load(at: .now)
    }

    func getSnapshot(in context: Context, completion: @escaping (DecisionsEntry) -> Void) {
        completion(Self.load(at: .now))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DecisionsEntry>) -> Void) {
        let now = Date.now
        let entries = (0..<8).map { Self.load(at: now.addingTimeInterval(TimeInterval($0 * 15 * 60))) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private static func load(at date: Date) -> DecisionsEntry {
        guard let store = DecisionsSnapshotStore.appGroup, let snapshot = store.load() else {
            return DecisionsEntry(date: date, snapshot: nil, faces: [:])
        }
        let faces = snapshot.avatarFiles.reduce(into: [String: UIImage]()) { faces, file in
            faces[file] = UIImage(contentsOfFile: store.avatarURL(file).path)
        }
        return DecisionsEntry(date: date, snapshot: snapshot, faces: faces)
    }
}

extension DecisionsSnapshot {
    /// The Inbox, or one Decision in it (`HausLink`).
    func link(_ card: DecisionCard? = nil) -> URL {
        guard let card else { return HausLink.inbox(serverID: serverID).url }
        return HausLink.decision(serverID: serverID, decisionID: card.id).url
    }
}
