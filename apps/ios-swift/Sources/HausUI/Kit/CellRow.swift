import SwiftUI

/// A flat cell (desktop `components/ui/cell-row.tsx`): the label at the
/// start, and at the end either a muted fact or the one trigger, a compact
/// ghost that hugs its value. Rows sit in a `.plain` `List` with
/// surface-separator hairlines, no card and no icon. A long value truncates
/// beside its label; at accessibility text sizes the value drops under it.
struct CellRow<Value: View>: View {
    private let label: String
    private let value: Value

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(_ label: String, @ViewBuilder value: () -> Value) {
        self.label = label
        self.value = value()
    }

    var body: some View {
        Group {
            if dynamicTypeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 2) {
                    title
                    value.environment(\.isCellRowStacked, true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                HStack(spacing: 16) {
                    title.fixedSize()
                    Spacer(minLength: 0)
                    value
                }
            }
        }
        .accessibilityElement(children: .contain)
        .listRowSeparatorTint(HausPlatformColor.surfaceSeparator)
        .listRowBackground(Color.clear)
    }

    private var title: some View {
        Text(label)
            .hausFont(.chromeEmphasized)
            .foregroundStyle(HausPlatformColor.ink)
    }
}

extension EnvironmentValues {
    /// True when a cell's value sits under its label, so a trigger hangs
    /// past the leading edge instead of the trailing one.
    @Entry var isCellRowStacked = false
}

extension CellRow where Value == CellFactText {
    /// A value nobody changes here, in muted text.
    init(_ label: String, fact: String) {
        self.init(label) { CellFactText(text: fact) }
    }
}

struct CellFactText: View {
    let text: String

    var body: some View {
        Text(text)
            .hausFont(.chrome)
            .foregroundStyle(HausPlatformColor.mutedInk)
            .lineLimit(1)
            .textSelection(.enabled)
    }
}

/// What a trigger shows: its value, then the chevron that says how it opens.
struct CellTriggerLabel<Leading: View>: View {
    enum Indicator {
        /// A `Menu` of choices.
        case menu
        /// A pushed editor.
        case push
    }

    let value: String
    let indicator: Indicator
    private let leading: Leading

    init(_ value: String, indicator: Indicator, @ViewBuilder leading: () -> Leading) {
        self.value = value
        self.indicator = indicator
        self.leading = leading()
    }

    var body: some View {
        HStack(spacing: 6) {
            leading
            Text(value)
                .hausFont(.chrome)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            Image(systemName: indicator == .menu ? "chevron.up.chevron.down" : "chevron.right")
                .imageScale(.small)
                .hausFont(.metadata)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .accessibilityHidden(true)
        }
    }
}

extension CellTriggerLabel where Leading == EmptyView {
    init(_ value: String, indicator: Indicator) {
        self.init(value, indicator: indicator) { EmptyView() }
    }
}

/// The trigger's ghost: it hugs the value at the small button height, washes
/// 8% ink while pressed, and hangs past the row's trailing edge by its own
/// padding so the chevron lines up with the hairline's end. Under its label
/// it hangs past the leading edge instead, so the value lines up with it.
struct CellTriggerStyle: ButtonStyle {
    @ScaledMetric(relativeTo: .subheadline) private var height = HausDensity.buttonHeightSmall
    @Environment(\.isCellRowStacked) private var isStacked

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, Self.padding)
            .frame(minHeight: height)
            .background(
                HausPlatformColor.ink.opacity(configuration.isPressed ? 0.08 : 0),
                in: .haus(HausRadius.medium)
            )
            .frame(minHeight: HausDensity.hitTarget)
            .contentShape(.rect)
            .padding(isStacked ? .leading : .trailing, -Self.padding)
    }

    private static let padding: CGFloat = 8
}

extension ButtonStyle where Self == CellTriggerStyle {
    static var cellTrigger: CellTriggerStyle { CellTriggerStyle() }
}
