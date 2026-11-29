import SwiftUI

/// The Task pane's Activity | Files tabs, as the desktop App's agent panel
/// draws its tabs: a transparent list whose shown tab sits on the default
/// fill, a rounded rectangle 28 pt tall, the other tab in muted ink.
struct TaskPaneTabStrip: View {
    @Binding var section: TaskPaneSection

    @ScaledMetric(relativeTo: .footnote) private var height = HausDensity.taskTabStrip
    @ScaledMetric(relativeTo: .footnote) private var tabHeight: CGFloat = 28

    var body: some View {
        HStack(spacing: 2) {
            ForEach(TaskPaneSection.allCases, id: \.self) { tab in
                Button {
                    section = tab
                } label: {
                    Text(tab.title)
                        .hausFont(.denseChip)
                        .foregroundStyle(tab == section ? HausPlatformColor.ink : HausPlatformColor.mutedInk)
                        .padding(.horizontal, 10)
                        .frame(height: tabHeight)
                        .background {
                            if tab == section {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(HausPlatformColor.fill)
                            }
                        }
                        .frame(minHeight: height)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(tab == section ? [.isButton, .isSelected] : .isButton)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, HausDensity.listInset - 10)
        .animation(.easeOut(duration: 0.15), value: section)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Show")
    }
}
