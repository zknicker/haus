import SwiftUI

/// A list section's label with its count beside it: "In progress 3". In the
/// dense list column it is the desktop sidebar's section label, 14 pt medium
/// in the muted ink, with any count fainter.
struct SectionCountLabel: View {
    private let title: String
    private let count: Int?

    @Environment(\.isDenseList) private var isDense

    init(_ title: String, count: Int? = nil) {
        self.title = title
        self.count = count
    }

    var body: some View {
        HStack(spacing: isDense ? 6 : 8) {
            Text(title)
            if let count {
                Text(count, format: .number)
                    .monospacedDigit()
                    .foregroundStyle(isDense ? HausPlatformColor.faintInk : HausPlatformColor.mutedInk)
            }
        }
        .hausFont(isDense ? .denseRowLabelEmphasized : .sectionLabel)
        .foregroundStyle(HausPlatformColor.mutedInk)
        .lineLimit(1)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}
