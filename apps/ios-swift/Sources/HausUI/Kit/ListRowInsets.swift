import SwiftUI

extension View {
    /// A dense role in the dense list column, else the system text style a
    /// regular row has always used.
    @ViewBuilder
    func denseAware(_ isDense: Bool, dense: HausTextRole, regular: Font) -> some View {
        if isDense { hausFont(dense) } else { font(regular) }
    }

    /// A row in a plain Haus list: 20 pt margins by default, no separators, on
    /// the canvas. In the dense list column the margin is at most 16 pt.
    func hausPlainRow(margin: CGFloat = 20) -> some View {
        modifier(PlainListRow(margin: margin, selection: nil))
    }

    /// A selectable row in a plain Haus list. In the dense list column its
    /// selection fill sits 12 pt in from the column, 2 pt from the next row,
    /// with the label padded 4 pt inside it by `hausRowPadding()`, as the
    /// desktop sidebar insets its rows; elsewhere it takes the plain row's
    /// margins.
    func hausSelectableRow(_ isSelected: Bool) -> some View {
        modifier(PlainListRow(margin: 20, selection: isSelected))
    }

    /// A row's content inside its selection fill: 4 pt in the dense list
    /// column, where a scrolling stack pads the fill `HausDensity.rowInset`
    /// from the column. Set it inside a row button's label so the whole row,
    /// out to the column's edges, takes the tap.
    func hausRowPadding() -> some View {
        modifier(RowPadding())
    }

    /// A section label row: 28 pt above and 10 pt below; in the dense list
    /// column the desktop sidebar's 28 pt label, 24 pt below the section
    /// before and 4 pt over its rows, the first 8 pt under the header.
    func hausSectionLabelRow(isFirst: Bool = false) -> some View {
        modifier(SectionLabelRow(isFirst: isFirst))
    }
}

private struct PlainListRow: ViewModifier {
    let margin: CGFloat
    let selection: Bool?
    @Environment(\.isDenseList) private var isDense

    func body(content: Content) -> some View {
        rowContent(content)
            .listRowInsets(EdgeInsets(top: gap, leading: inset, bottom: gap, trailing: inset))
            .listRowSeparator(.hidden)
            .listRowBackground(HausPlatformColor.canvas)
    }

    @ViewBuilder
    private func rowContent(_ content: Content) -> some View {
        if let selection {
            content.listSelection(selection)
        } else {
            content
        }
    }

    private var gap: CGFloat {
        isDense && selection != nil ? HausDensity.rowGap / 2 : 0
    }

    private var inset: CGFloat {
        guard isDense else { return margin }
        return selection == nil ? min(margin, HausDensity.listInset) : HausDensity.rowInset
    }
}

private struct RowPadding: ViewModifier {
    @Environment(\.isDenseList) private var isDense

    func body(content: Content) -> some View {
        content
            .padding(.horizontal, isDense ? HausDensity.rowPadding : 0)
            .contentShape(RowTapArea(outset: isDense ? HausDensity.rowInset : 0))
    }
}

/// A row's frame widened across the inset between its selection fill and the
/// column's edges, so a tap beside the fill still opens the row.
private struct RowTapArea: Shape {
    let outset: CGFloat

    func path(in rect: CGRect) -> Path {
        Path(rect.insetBy(dx: -outset, dy: 0))
    }
}

private struct SectionLabelRow: ViewModifier {
    let isFirst: Bool
    @Environment(\.isDenseList) private var isDense

    func body(content: Content) -> some View {
        content
            .frame(minHeight: isDense ? HausDensity.sectionLabelHeight : nil, alignment: .leading)
            .padding(.top, top)
            .padding(.bottom, isDense ? HausDensity.sectionLabelGap : 10)
            .hausPlainRow()
    }

    private var top: CGFloat {
        if isDense { return isFirst ? HausDensity.firstSectionTop : HausDensity.sectionTop }
        return isFirst ? 24 : 28
    }
}
