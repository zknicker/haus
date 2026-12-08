import CoreGraphics
import SwiftUI

/// Where a lifted message, its reaction bar, and its menu go (iMessage's
/// arrangement): the shape stays where it was pressed unless the bar above or
/// the menu below would leave the screen, and a shape too tall for both is
/// cut to the room between them. Bar and menu hang off the shape's own edge.
struct MessageLiftLayout: Equatable {
    let shape: CGRect
    let bar: CGRect
    let menu: CGRect

    static let gap: CGFloat = 8

    static func place(
        shape origin: CGRect,
        edge: HorizontalEdge,
        bar barSize: CGSize,
        menu menuSize: CGSize,
        in bounds: CGRect
    ) -> Self {
        let room = bounds.height - barSize.height - menuSize.height - gap * 2
        let height = max(0, min(origin.height, room))
        let lowest = bounds.minY + barSize.height + gap
        let highest = bounds.maxY - menuSize.height - gap - height
        let top = max(lowest, min(origin.minY, highest))
        let shape = CGRect(x: origin.minX, y: top, width: origin.width, height: height)
        return Self(
            shape: shape,
            bar: CGRect(
                origin: CGPoint(x: hang(barSize.width, off: shape, edge: edge, in: bounds), y: shape.minY - gap - barSize.height),
                size: barSize
            ),
            menu: CGRect(
                origin: CGPoint(x: hang(menuSize.width, off: shape, edge: edge, in: bounds), y: shape.maxY + gap),
                size: menuSize
            )
        )
    }

    private static func hang(_ width: CGFloat, off shape: CGRect, edge: HorizontalEdge, in bounds: CGRect) -> CGFloat {
        let x = edge == .leading ? shape.minX : shape.maxX - width
        return max(bounds.minX, min(x, bounds.maxX - width))
    }
}
