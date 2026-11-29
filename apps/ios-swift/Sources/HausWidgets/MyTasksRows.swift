import HausModels
import SwiftUI
import WidgetKit

/// The widget's header: the ghost, "My Tasks", and how many there are.
struct MyTasksHeader: View {
    let count: String

    var body: some View {
        HStack(spacing: 6) {
            WidgetGhost(height: 15)
            Text("My Tasks")
                .font(HausFont.font(size: 13, weight: .semibold))
            Spacer(minLength: 4)
            Text(count)
                .font(HausFont.font(size: 12, weight: .medium))
                .monospacedDigit()
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .frame(height: 16)
    }
}

/// One Task on one line, as the desktop Task list draws it: the face with its
/// activity badge, the title, then on wider sizes the status chip and age.
struct MyTasksRow: View {
    let row: WidgetTaskRow
    let face: UIImage?
    let faceSide: CGFloat
    let titleSize: CGFloat
    let showsFacts: Bool
    let now: Date

    var body: some View {
        HStack(spacing: 9) {
            WidgetTaskFace(lead: row.lead, image: face, status: row.status, side: faceSide)
            Text(row.title)
                .font(HausFont.font(size: titleSize, weight: .medium))
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if showsFacts {
                MyTasksStatusChip(status: row.status)
                Text(HausCompactRelativeTime.label(for: row.createdAt, now: now))
                    .font(HausFont.font(size: 11, weight: .regular))
                    .monospacedDigit()
                    .foregroundStyle(HausPlatformColor.faintInk)
                    .frame(minWidth: 22, alignment: .trailing)
            }
        }
        .frame(maxHeight: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.title)
        .accessibilityValue(row.status.label)
    }
}

/// The desktop row's status chip. Its word carries the status, so it still
/// reads when a tinted or clear Home Screen takes its color away.
struct MyTasksStatusChip: View {
    let status: TaskActivityStatus

    var body: some View {
        Text(status.label)
            .font(HausFont.font(size: 10.5, weight: .semibold))
            .foregroundStyle(status.widgetTint)
            .padding(.horizontal, 7)
            .frame(height: 18)
            .background(ground, in: .capsule)
            .widgetAccentable()
    }

    private var ground: Color {
        switch status {
        case .waiting, .idle: HausPlatformColor.fill
        case .needsYou, .working, .failed: status.widgetTint.opacity(0.17)
        }
    }
}

/// Rows split by hairlines, each in an equal share of the height.
struct MyTasksRowList<Row: View>: View {
    let rows: [WidgetTaskRow]
    let rowHeight: CGFloat
    @ViewBuilder let content: (WidgetTaskRow) -> Row

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                if index > 0 {
                    HausPlatformColor.hairline.frame(height: 0.5)
                }
                content(row).frame(height: rowHeight)
            }
        }
    }
}

extension TaskActivityStatus {
    /// The web App's activity chip colors: caution while it needs you,
    /// accent while working, critical after a failure, muted otherwise.
    var widgetTint: Color {
        switch self {
        case .needsYou: HausPlatformColor.caution
        case .working: HausPlatformColor.accentInk
        case .failed: HausPlatformColor.critical
        case .waiting, .idle: HausPlatformColor.mutedInk
        }
    }
}
