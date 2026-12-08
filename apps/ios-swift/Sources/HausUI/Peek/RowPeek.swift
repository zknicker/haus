import SwiftUI

/// A row that opens a chat: a long press lifts a peek of that chat rather
/// than the row, with the row's menu below it, and tapping the peek opens it.
struct RowPeek {
    let target: HomeRowTarget
    /// Read when the menu opens, so it shows the row's state then.
    let menu: () -> [[RowMenuItem]]
    let open: () -> Void
    /// The corner of what the press lifts before the peek grows from it.
    var cornerRadius: CGFloat = HausDensity.selectionRadius
}

extension View {
    /// Gives the row ChatGPT's long press: a peek of its destination over
    /// the row's menu.
    func rowPeek(_ peek: RowPeek) -> some View {
        #if os(iOS)
        modifier(RowPeekModifier(peek: peek))
        #else
        self
        #endif
    }
}

#if os(iOS)
private struct RowPeekModifier: ViewModifier {
    let peek: RowPeek

    @Environment(\.chatPeek) private var source
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    func body(content: Content) -> some View {
        content.background {
            RowPeekAnchor(
                content: RowPeekContent(
                    menu: peek.menu,
                    open: peek.open,
                    cornerRadius: peek.cornerRadius,
                    preview: { [target = peek.target, source, colorScheme, dynamicTypeSize] in
                        AnyView(
                            ChatPeekView(target: target, source: source)
                                .environment(\.colorScheme, colorScheme)
                                .environment(\.dynamicTypeSize, dynamicTypeSize)
                        )
                    }
                )
            )
        }
    }
}
#endif
