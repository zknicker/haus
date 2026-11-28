import CoreGraphics
import HausModels

/// One drag on the list column's edge. The column follows the finger live:
/// it changes state the moment the edge crosses a snap width, and lets go on
/// the state it shows. Content never squeezes in between, since each state
/// draws at its own width.
public struct ListColumnDrag: Equatable, Sendable {
    /// Where the edge sat when the finger came down. The touch area stays
    /// there for the whole drag.
    public let startEdge: CGFloat
    public private(set) var live: ListColumn

    public init(from column: ListColumn, startEdge: CGFloat) {
        self.startEdge = startEdge
        live = column
    }

    /// The edge moved to `edge`. Within `snapHysteresis` of a snap width the
    /// column keeps the state it shows.
    public mutating func move(to edge: CGFloat, hasRail: Bool) {
        let narrower = ListColumnLayout.released(at: edge - ListColumnLayout.snapHysteresis, hasRail: hasRail)
        let wider = ListColumnLayout.released(at: edge + ListColumnLayout.snapHysteresis, hasRail: hasRail)
        if narrower == wider {
            live = narrower
        } else if live != narrower, live != wider {
            live = ListColumnLayout.released(at: edge, hasRail: hasRail)
        }
    }
}
