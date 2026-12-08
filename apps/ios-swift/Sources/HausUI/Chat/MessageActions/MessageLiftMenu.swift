import SwiftUI

#if os(iOS)

/// The short glass menu under a lifted message: its action groups, divided,
/// and who reacted when anyone has.
struct MessageLiftMenu: View {
    let groups: [[MessageAction]]
    let summary: (count: String, names: String)?
    let onAction: (MessageAction) -> Void
    let onReactors: () -> Void

    static let width: CGFloat = 250

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(groups.enumerated()), id: \.offset) { index, group in
                if index > 0 { divider }
                ForEach(group) { action in
                    MessageLiftMenuRow(title: action.title, systemImage: action.systemImage) { onAction(action) }
                }
            }
            if let summary {
                if !groups.isEmpty { divider }
                MessageLiftMenuRow(
                    title: summary.count,
                    detail: summary.names,
                    systemImage: "face.smiling",
                    action: onReactors
                )
                .accessibilityHint("Shows who reacted")
            }
        }
        .padding(.vertical, 6)
        .frame(width: Self.width)
        .glassEffect(.regular, in: .rect(cornerRadius: HausRadius.grouped))
    }

    private var divider: some View {
        Rectangle()
            .fill(HausPlatformColor.label.opacity(0.08))
            .frame(height: 6)
            .padding(.vertical, 4)
            .accessibilityHidden(true)
    }
}

/// One menu row: the glyph leading, then the title, as ChatGPT draws it.
private struct MessageLiftMenuRow: View {
    let title: String
    var detail: String?
    let systemImage: String
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var glyphColumn: CGFloat = 24
    @ScaledMetric(relativeTo: .body) private var rowHeight: CGFloat = 46

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: systemImage)
                    .frame(width: glyphColumn)
                    .foregroundStyle(HausPlatformColor.ink)
                Text(title)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                if let detail {
                    Text(detail)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .hausFont(.reading)
            .padding(.horizontal, 18)
            .frame(minHeight: rowHeight)
            .contentShape(.rect)
        }
        .buttonStyle(MessageLiftMenuPressStyle())
    }
}

private struct MessageLiftMenuPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(HausPlatformColor.label.opacity(configuration.isPressed ? 0.08 : 0))
    }
}
#endif
