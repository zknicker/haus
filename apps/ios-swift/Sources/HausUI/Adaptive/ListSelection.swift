import SwiftUI

extension View {
    /// The one selection treatment beside a content pane (specs/ios-app.md,
    /// iPhone Duo), in the rail, the lists and You alike, after the desktop
    /// sidebar's current row: the label color at 7% (12% dark) on a 12 pt
    /// continuous corner, never an accent fill. A row inside reads
    /// `\.isListRowSelected` to set its label medium.
    public func listSelection(_ isSelected: Bool) -> some View {
        modifier(ListSelection(isSelected: isSelected))
    }
}

extension EnvironmentValues {
    /// True inside the row the detail beside the list shows.
    @Entry var isListRowSelected = false
}

private struct ListSelection: ViewModifier {
    let isSelected: Bool
    @Environment(\.colorScheme) private var colorScheme

    func body(content: Content) -> some View {
        content
            .environment(\.isListRowSelected, isSelected)
            .background {
                if isSelected {
                    HausPlatformColor.label
                        .opacity(colorScheme == .dark ? HausDensity.selectionFillDark : HausDensity.selectionFillLight)
                        .clipShape(.haus(HausDensity.selectionRadius))
                }
            }
            .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
