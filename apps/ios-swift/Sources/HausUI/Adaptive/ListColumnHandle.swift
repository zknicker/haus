import HausModels
import SwiftUI

/// The list column's trailing edge as a drag target, drawn over the whole
/// split. Nothing shows at rest: a touch area from 4 pt inside the edge to
/// 16 pt past it takes the finger on touch-down, ahead of the list's
/// scrolling and the system's own column drag, which never see a touch that
/// lands in it. It stays clear of the column's own buttons (`ListColumnLayout`). A
/// hidden column's edge is the screen's leading edge, and its touch area the
/// strip inside it, so the column drags back out from there.
///
/// While the finger moves, the column's edge follows it as a canvas panel
/// between the edge and the finger with a hairline at the finger, so the
/// list keeps its own layout and is covered or uncovered rather than
/// squeezed. Letting go springs the panel back to the edge.
struct ListColumnHandle: View {
    /// Where the touch area sits: the edge, or where a drag began.
    let anchor: CGFloat
    /// Where the column's edge is drawn now.
    let edge: CGFloat
    let size: CGSize
    let fold: Fold?
    let hasRail: Bool
    let onMove: (CGFloat) -> Void
    let onRelease: (CGFloat) -> Void
    let onSettle: () -> Void
    let onChoose: (ListColumn) -> Void

    @GestureState(resetTransaction: Transaction(animation: .smooth(duration: 0.25)))
    private var finger: CGFloat?

    var body: some View {
        let span = ListColumnLayout.handleSpan(height: size.height, fold: fold)
        let drawn = finger.map { ListColumnLayout.drawnEdge(finger: $0, width: size.width) } ?? edge
        let touch = ListColumnLayout.handleRange(anchor: anchor)
        ZStack(alignment: .topLeading) {
            panel(drawn: drawn)
            strip
                .frame(width: touch.upperBound - touch.lowerBound, height: span.upperBound - span.lowerBound)
                .offset(x: touch.lowerBound, y: span.lowerBound)
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .onChange(of: finger == nil) { _, settled in
            if settled { onSettle() }
        }
    }

    /// Widening, the panel also covers the rail's own hairline at the edge.
    private func panel(drawn: CGFloat) -> some View {
        let lead = drawn > edge ? edge - 1 : drawn
        return ZStack(alignment: .topLeading) {
            HausPlatformColor.canvas
                .frame(width: max(drawn, edge) - lead)
                .offset(x: lead)
            HausPlatformColor.hairline
                .frame(width: 1)
                .offset(x: drawn - 1)
                .opacity(finger == nil ? 0 : 1)
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .ignoresSafeArea(edges: .vertical)
        .allowsHitTesting(false)
        .transaction(value: edge) { $0.animation = nil }
    }

    private var strip: some View {
        Color.clear
            .contentShape(.rect)
            .gesture(drag)
            .accessibilityElement()
            .accessibilityLabel("List width")
            .accessibilityAddTraits(.isButton)
            .accessibilityActions {
                ForEach(actions, id: \.self) { column in
                    Button(Self.actionTitle(column)) { onChoose(column) }
                }
            }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
            .updating($finger) { value, finger, _ in finger = anchor + value.translation.width }
            .onChanged { value in onMove(anchor + value.translation.width) }
            .onEnded { value in onRelease(anchor + value.translation.width) }
    }

    private var actions: [ListColumn] {
        ListColumn.allCases.filter { $0 != .rail || hasRail }
    }

    private static func actionTitle(_ column: ListColumn) -> String {
        switch column {
        case .full: "Show list"
        case .rail: "Show rail"
        case .hidden: "Hide list"
        }
    }
}
