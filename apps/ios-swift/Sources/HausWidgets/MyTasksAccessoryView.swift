import HausModels
import SwiftUI
import WidgetKit

/// My Tasks on the Lock Screen, where everything renders in one vibrant
/// tone: the top Task's title and status glyph inline, its Captain in the
/// circle, and the top three Tasks in the rectangle.
struct MyTasksAccessoryView: View {
    let entry: MyTasksEntry

    @Environment(\.widgetFamily) private var family

    var body: some View {
        switch entry.state {
        case .signedOut:
            calm("Open Haus to sign in")
        case let .tasks(snapshot, _) where snapshot.rows.isEmpty:
            calm("No active Tasks")
                .widgetURL(HausLink.tasks(serverID: snapshot.serverID).url)
        case let .tasks(snapshot, faces):
            tasks(snapshot, faces: faces)
                .widgetURL(HausLink.task(serverID: snapshot.serverID, taskID: snapshot.rows[0].id).url)
        }
    }

    @ViewBuilder
    private func tasks(_ snapshot: WidgetSnapshot, faces: [String: UIImage]) -> some View {
        let top = snapshot.rows[0]
        switch family {
        case .accessoryInline:
            Label {
                Text(top.title)
            } icon: {
                Image(systemName: top.status.inlineSymbol)
            }
            .accessibilityValue(top.status.label)
        case .accessoryCircular:
            WidgetTaskFace(lead: top.lead, image: face(top, faces), status: top.status, side: 40)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(top.title)
                .accessibilityValue(top.status.label)
        default:
            VStack(alignment: .leading, spacing: 4) {
                ForEach(snapshot.rows.prefix(3)) { row in
                    HStack(spacing: 6) {
                        WidgetTaskFace(lead: row.lead, image: face(row, faces), side: 15)
                        Text(row.title)
                            .font(HausFont.font(size: 13, weight: .semibold))
                            .lineLimit(1)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(row.title)
                    .accessibilityValue(row.status.label)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private func calm(_ title: String) -> some View {
        switch family {
        case .accessoryInline:
            Text(title)
        case .accessoryCircular:
            WidgetGhost(height: 28)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityLabel(title)
        default:
            HStack(spacing: 8) {
                WidgetGhost(height: 22)
                Text(title)
                    .font(HausFont.font(size: 13, weight: .semibold))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func face(_ row: WidgetTaskRow, _ faces: [String: UIImage]) -> UIImage? {
        row.lead.avatarFile.flatMap { faces[$0] }
    }
}

extension TaskActivityStatus {
    /// The status as one SF Symbol for the inline accessory, which draws no
    /// custom shapes: the disc's own shapes where a symbol has them.
    var inlineSymbol: String {
        switch self {
        case .needsYou: "smallcircle.filled.circle"
        case .working: "circle.lefthalf.filled"
        case .failed: "exclamationmark.circle"
        case .waiting, .idle: "circle"
        }
    }
}
