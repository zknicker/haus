import SwiftUI

extension EnvironmentValues {
    /// Brings back a split's full list column, through the same choice a drag
    /// makes, so beside a Task it moves only that Task's column. Set inside
    /// its detail while the column is hidden, and on its rail.
    @Entry public var revealListColumn: (() -> Void)? = nil
    /// True inside a split tab's list column, whose screen titles lead the
    /// column under stock bars.
    @Entry public var isListColumn = false
    /// True in a split's detail while the full list leads it, so Task mode's
    /// panes split what is left instead of meeting at a fold they no longer span.
    @Entry public var listColumnIsFull = false
}

extension View {
    /// The detail's Show list while its list column is hidden. Haus draws it:
    /// the system's sidebar button sat in the detail column's own bar, which
    /// the conversation's stack covers, so with bars horizontal (inner
    /// portrait) a hidden list could not come back.
    public func showListButton() -> some View {
        modifier(ShowListButton())
    }
}

private struct ShowListButton: ViewModifier {
    @Environment(\.revealListColumn) private var reveal

    func body(content: Content) -> some View {
        content.toolbar {
            if let reveal {
                ToolbarItem(placement: .navigation) {
                    Button("Show list", systemImage: "sidebar.leading", action: reveal)
                }
            }
        }
    }
}
