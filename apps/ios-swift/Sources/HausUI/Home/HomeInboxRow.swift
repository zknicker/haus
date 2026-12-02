import SwiftUI

/// Home's first row: the Inbox, with how many open Decisions wait on the
/// person and their count as a badge.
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
                VStack(alignment: .leading, spacing: 1) {
                    Text("Inbox")
                        .hausFont(.denseDetailTitle)
                        .foregroundStyle(HausPlatformColor.ink)
                    Text(DecisionsInboxView.countLine(count))
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .contentTransition(.numericText())
                }
                Spacer(minLength: 8)
                if count > 0 {
                    Text("\(count)")
                        .hausFont(.denseBadge)
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7)
                        .frame(minWidth: 22, minHeight: 22)
                        .background(HausPlatformColor.critical, in: .capsule)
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
        .accessibilityLabel("Inbox, \(DecisionsInboxView.countLine(count))")
        .animation(.default, value: count)
    }
}
