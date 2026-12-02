import SwiftUI

/// Home's first row: the Inbox, with the open Decisions' count as a badge,
/// like the desktop sidebar's Inbox link.
struct HomeInboxRow: View {
    let count: Int
    let isSelected: Bool
    let onOpen: () -> Void

    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 34

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                Image(systemName: "tray.full")
                    .font(.system(size: mark * 0.47, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: mark, height: mark)
                    .background(HausPlatformColor.accent, in: .rect(cornerRadius: mark * 0.26, style: .continuous))
                Text("Inbox")
                    .hausFont(.denseDetailTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                Spacer(minLength: 8)
                if count > 0 {
                    Text("\(count)")
                        .hausFont(.denseBadge)
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7)
                        .frame(minWidth: 22, minHeight: 22)
                        .background(HausPlatformColor.accent, in: .capsule)
                        .contentTransition(.numericText())
                }
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(HausPlatformColor.faintInk)
            }
            .contentShape(.rect)
            .hausRowPadding()
        }
        .buttonStyle(.plain)
        .hausSelectableRow(isSelected)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(Self.accessibilityLabel(count))
        .animation(.default, value: count)
    }

    static func accessibilityLabel(_ count: Int) -> String {
        count > 0 ? "Inbox, \(count) \(count == 1 ? "Decision" : "Decisions")" : "Inbox"
    }
}
