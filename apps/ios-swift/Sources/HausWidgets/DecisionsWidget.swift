import HausModels
import SwiftUI
import UIKit
import WidgetKit

/// The decisions that wait on the person, top first, with their options as
/// buttons. Prototype.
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
    /// `haus://servers/<serverId>/decisions[/<id>][?option=<n>]`, which opens
    /// Decisions; a chosen option rides along by its number.
    func link(_ card: DecisionCard? = nil, option: Int? = nil) -> URL {
        var components = URLComponents()
        components.scheme = "haus"
        components.host = "servers"
        components.path = "/\(serverID)/decisions" + (card.map { "/\($0.id)" } ?? "")
        components.queryItems = option.map { [URLQueryItem(name: "option", value: "\($0 + 1)")] }
        return components.url ?? URL(fileURLWithPath: "/")
    }
}
