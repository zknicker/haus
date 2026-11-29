import HausModels
import SwiftUI
import WidgetKit

/// The My Tasks widget at every size. Rows are one line each everywhere;
/// medium and large add the status chip and age. Small is one tap target,
/// the top Task; medium and large open each row's Task and the Tasks tab
/// from the header.
struct MyTasksWidgetView: View {
    let entry: MyTasksEntry

    @Environment(\.widgetFamily) private var family

    var body: some View {
        content.containerBackground(for: .widget) { background }
    }

    @ViewBuilder
    private var content: some View {
        switch family {
        case .accessoryInline, .accessoryCircular, .accessoryRectangular:
            MyTasksAccessoryView(entry: entry)
        default:
            home
        }
    }

    @ViewBuilder
    private var home: some View {
        switch entry.state {
        case .signedOut:
            MyTasksCalmView(title: "Open Haus to sign in")
        case let .tasks(snapshot, _) where snapshot.rows.isEmpty:
            MyTasksCalmView(title: "No active Tasks")
                .widgetURL(HausLink.tasks(serverID: snapshot.serverID).url)
        case let .tasks(snapshot, faces):
            switch family {
            case .systemSmall where snapshot.isQuiet:
                MyTasksQuietView(snapshot: snapshot, faces: faces)
                    .widgetURL(HausLink.tasks(serverID: snapshot.serverID).url)
            case .systemSmall:
                small(snapshot, faces: faces)
            case .systemMedium:
                list(snapshot, faces: faces, rows: 4, rowHeight: 27, faceSide: 22)
            default:
                list(snapshot, faces: faces, rows: WidgetSnapshot.rowLimit, rowHeight: 32, faceSide: 24)
            }
        }
    }

    private func small(_ snapshot: WidgetSnapshot, faces: [String: UIImage]) -> some View {
        let shown = Array(snapshot.rows.prefix(3))
        let hidden = snapshot.hiddenCount(showing: shown.count)
        return VStack(alignment: .leading, spacing: 6) {
            MyTasksHeader(count: "\(snapshot.activeCount)")
            MyTasksRowList(rows: shown, rowHeight: 28) { row in
                MyTasksRow(row: row, face: face(row, faces), faceSide: 22, titleSize: 12.5, showsFacts: false, now: entry.date)
            }
            Spacer(minLength: 0)
            if hidden > 0 {
                Text("+\(hidden) more")
                    .font(HausFont.font(size: 12, weight: .medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(shown.first.map { link(snapshot, $0) } ?? HausLink.tasks(serverID: snapshot.serverID).url)
    }

    private func list(
        _ snapshot: WidgetSnapshot,
        faces: [String: UIImage],
        rows: Int,
        rowHeight: CGFloat,
        faceSide: CGFloat
    ) -> some View {
        let tasksURL = HausLink.tasks(serverID: snapshot.serverID).url
        return VStack(alignment: .leading, spacing: 8) {
            Link(destination: tasksURL) {
                MyTasksHeader(count: "\(snapshot.activeCount) active")
            }
            MyTasksRowList(rows: Array(snapshot.rows.prefix(rows)), rowHeight: rowHeight) { row in
                Link(destination: link(snapshot, row)) {
                    MyTasksRow(row: row, face: face(row, faces), faceSide: faceSide, titleSize: 13, showsFacts: true, now: entry.date)
                }
            }
            Spacer(minLength: 0)
            if family == .systemLarge {
                Link(destination: tasksURL) {
                    HStack(spacing: 3) {
                        Text("All tasks")
                        Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
                    }
                    .font(HausFont.font(size: 12, weight: .medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(tasksURL)
    }

    @ViewBuilder
    private var background: some View {
        switch family {
        case .accessoryCircular: AccessoryWidgetBackground()
        case .accessoryInline, .accessoryRectangular: Color.clear
        default: HausPlatformColor.card
        }
    }

    private func link(_ snapshot: WidgetSnapshot, _ row: WidgetTaskRow) -> URL {
        HausLink.task(serverID: snapshot.serverID, taskID: row.id).url
    }

    private func face(_ row: WidgetTaskRow, _ faces: [String: UIImage]) -> UIImage? {
        row.lead.avatarFile.flatMap { faces[$0] }
    }
}

/// Small's state when nothing waits on the reader: the ghost, "All quiet",
/// and who is still working.
struct MyTasksQuietView: View {
    let snapshot: WidgetSnapshot
    let faces: [String: UIImage]

    var body: some View {
        VStack(spacing: 0) {
            WidgetGhost(height: 45)
            Text("All quiet")
                .font(HausFont.font(size: 14, weight: .semibold))
                .padding(.top, 8)
            HStack(spacing: 5) {
                if snapshot.workingCount > 0 {
                    TaskActivityDisc(state: .active(.working), size: 12).widgetAccentable()
                    Text("\(snapshot.workingCount) working")
                } else {
                    Text("\(snapshot.activeCount) active")
                }
            }
            .font(HausFont.font(size: 11.5, weight: .regular))
            .foregroundStyle(HausPlatformColor.mutedInk)
            .padding(.top, 3)
            HStack(spacing: -5) {
                ForEach(working) { row in
                    WidgetTaskFace(lead: row.lead, image: row.lead.avatarFile.flatMap { faces[$0] }, side: 18)
                }
            }
            .padding(.top, 8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var working: [WidgetTaskRow] {
        Array(snapshot.rows.filter { $0.status == .working }.prefix(3))
    }
}

/// Nothing to list: the ghost and one calm line.
struct MyTasksCalmView: View {
    let title: String

    var body: some View {
        VStack(spacing: 8) {
            WidgetGhost(height: 36)
            Text(title)
                .font(HausFont.font(size: 13, weight: .semibold))
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
