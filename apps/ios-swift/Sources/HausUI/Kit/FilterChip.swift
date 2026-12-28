import SwiftUI

/// A filter in a row above a list: a 33pt capsule with a medium label.
///
/// Selected chips invert against the canvas; unselected ones sit on the fill
/// with a 1pt edge. A menu chip carries a trailing chevron, and an add chip a
/// leading faint plus. At the dense scale a chip is 30 pt and flat: a tonal
/// label wash when selected, the tertiary fill when not.
struct FilterChip: View {
    enum Accessory: Equatable, Sendable {
        case none
        case menu
        case add
    }

    private let title: String
    private let isSelected: Bool
    private let accessory: Accessory
    private let action: () -> Void

    init(
        _ title: String,
        isSelected: Bool = false,
        accessory: Accessory = .none,
        action: @escaping () -> Void
    ) {
        self.title = title
        self.isSelected = isSelected
        self.accessory = accessory
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            FilterChipLabel(title: title, isSelected: isSelected, accessory: accessory)
        }
        .buttonStyle(.pressable)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// A ``FilterChip`` that opens a menu of choices, such as "Open ⌄".
struct FilterChipMenu<Content: View>: View {
    private let title: String
    private let isSelected: Bool
    private let accessory: FilterChip.Accessory
    @ViewBuilder private let content: () -> Content

    init(
        _ title: String,
        isSelected: Bool = false,
        accessory: FilterChip.Accessory = .menu,
        @ViewBuilder content: @escaping () -> Content
    ) {
        self.title = title
        self.isSelected = isSelected
        self.accessory = accessory
        self.content = content
    }

    var body: some View {
        Menu(content: content) {
            FilterChipLabel(title: title, isSelected: isSelected, accessory: accessory)
        }
        .buttonStyle(.pressable)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// A filter in force, such as "Captain is Forge ×", which a tap removes.
struct FilterValueChip: View {
    let field: String
    let value: String
    let onRemove: () -> Void

    @ScaledMetric(relativeTo: .callout) private var height: CGFloat = 33
    @ScaledMetric(relativeTo: .footnote) private var denseHeight = HausDensity.chipHeight
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        Button(action: onRemove) {
            HStack(spacing: isDense ? HausDensity.chipGap : 6) {
                Text("\(field) is").foregroundStyle(HausPlatformColor.mutedInk)
                Text(value).foregroundStyle(HausPlatformColor.ink)
                Image(systemName: "xmark")
                    .hausFont(.chipGlyph)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .accessibilityHidden(true)
            }
            .hausFont(isDense ? .denseChip : .chip)
            .lineLimit(1)
            .padding(.horizontal, isDense ? HausDensity.chipPadding : 13)
            .frame(height: isDense ? denseHeight : height)
            .background(isDense ? HausPlatformColor.inputSurface : HausTone.fill.color, in: .capsule)
            .frame(minHeight: isDense ? HausDensity.hitTarget : nil)
            .contentShape(.rect)
        }
        .buttonStyle(.pressable)
        .accessibilityLabel("\(field) is \(value)")
        .accessibilityHint("Remove")
    }
}

private struct FilterChipLabel: View {
    let title: String
    let isSelected: Bool
    let accessory: FilterChip.Accessory

    @ScaledMetric(relativeTo: .callout) private var height: CGFloat = 33
    @ScaledMetric(relativeTo: .footnote) private var denseHeight = HausDensity.chipHeight
    @Environment(\.isDenseList) private var isDenseList
    @Environment(\.isDenseDetail) private var isDenseDetail
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        if isDenseList || isDenseDetail { dense } else { regular }
    }

    private var regular: some View {
        let style = FilterChipStyle(isSelected: isSelected)
        return HStack(spacing: 6) {
            if accessory == .add {
                glyph("plus").foregroundStyle(style.addGlyphInk.color)
            }
            Text(title)
                .hausFont(.chip)
                .lineLimit(1)
            if accessory == .menu {
                glyph("chevron.down")
            }
        }
        .padding(.horizontal, 13)
        .frame(height: height)
        .foregroundStyle(style.ink.color)
        .background(style.fill.color, in: .capsule)
        .overlay {
            if style.edgeWidth > 0 {
                Capsule().strokeBorder(HausPlatformColor.edge, lineWidth: style.edgeWidth)
            }
        }
        .contentShape(.capsule)
    }

    private var dense: some View {
        HStack(spacing: HausDensity.chipGap) {
            if accessory == .add {
                glyph("plus")
            }
            Text(title)
                .hausFont(isSelected ? .denseChipSelected : .denseChip)
                .lineLimit(1)
            if accessory == .menu {
                glyph("chevron.down")
            }
        }
        .padding(.horizontal, HausDensity.chipPadding)
        .frame(height: denseHeight)
        .foregroundStyle(isSelected ? HausPlatformColor.label : HausPlatformColor.secondaryLabel)
        .background(denseFill, in: .capsule)
        .overlay {
            if isSelected {
                Capsule().strokeBorder(HausPlatformColor.label.opacity(0.18), lineWidth: 0.5)
            }
        }
        .frame(minHeight: HausDensity.hitTarget)
        .contentShape(.rect)
    }

    private var denseFill: Color {
        isSelected ? HausPlatformColor.label.opacity(0.1) : HausPlatformColor.inputSurface
    }

    private func glyph(_ systemName: String) -> some View {
        Image(systemName: systemName)
            .hausFont(.chipGlyph)
            .accessibilityHidden(true)
    }
}

/// How a chip paints for its selection state.
struct FilterChipStyle: Equatable {
    let fill: HausTone
    let ink: HausTone
    let addGlyphInk: HausTone
    let edgeWidth: CGFloat

    init(isSelected: Bool) {
        if isSelected {
            fill = .selectedFill
            ink = .selectedInk
            addGlyphInk = .selectedInk
            edgeWidth = 0
        } else {
            fill = .fill
            ink = .ink
            addGlyphInk = .faintInk
            edgeWidth = 1
        }
    }
}
