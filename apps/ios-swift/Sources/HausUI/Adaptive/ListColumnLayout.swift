import HausModels
import SwiftUI

/// How wide a split tab's list column draws in each state, and where a drag
/// on its edge moves it between them.
public enum ListColumnLayout {
    public static let railWidth = HausDensity.railWidth
    /// The full list's one width. Haus fixes it, so the system never resizes
    /// the column and its rows never reflow under a drag.
    public static let fullWidth: CGFloat = 330
    /// The narrowest full list a book fold may hold.
    public static let fullMinimumWidth: CGFloat = 270
    /// How far the invisible touch area on the column's trailing edge reaches
    /// into the column: no farther than the 4 pt the rail's 44 pt marks and
    /// the list header's buttons leave free, so a tap on them stays theirs.
    public static let handleInsideReach: CGFloat = 4
    /// How far it reaches past the edge, over the detail's leading margin.
    public static let handleOutsideReach: CGFloat = 16
    /// An edge dragged narrower than this leaves the full list for the rail.
    public static let railSnapWidth: CGFloat = 200
    /// An edge dragged narrower than this hides the column.
    public static let hideSnapWidth: CGFloat = 40
    /// How far past a snap width the edge travels before the column changes
    /// back, so a finger resting on the line never flickers between states.
    public static let snapHysteresis: CGFloat = 8

    /// The column for an edge at `width`: hidden below 40 pt, the rail below
    /// 200 pt, else the full list. A tab without a rail hides below 200 pt.
    public static func released(at width: CGFloat, hasRail: Bool) -> ListColumn {
        if width < hideSnapWidth { return .hidden }
        if width < railSnapWidth { return hasRail ? .rail : .hidden }
        return .full
    }

    /// Where a column's trailing edge sits in a state.
    public static func edge(of column: ListColumn, fullWidth: CGFloat) -> CGFloat {
        switch column {
        case .full: fullWidth
        case .rail: railWidth
        case .hidden: 0
        }
    }

    /// Where the touch area runs across the split for an edge at `anchor`. A
    /// hidden column's edge is the screen's leading edge, so its touch area
    /// is the strip just inside it.
    public static func handleRange(anchor: CGFloat) -> ClosedRange<CGFloat> {
        max(anchor - handleInsideReach, 0)...(max(anchor, 0) + handleOutsideReach)
    }

    /// Where a dragged edge draws under a finger at `finger`: on the finger,
    /// at a third of its travel past the full list, and inside the split.
    public static func drawnEdge(finger: CGFloat, width: CGFloat) -> CGFloat {
        let pulled = finger > fullWidth ? fullWidth + (finger - fullWidth) / 3 : finger
        return min(max(pulled, 0), width)
    }

    /// Half open like a book with no Task beside the conversation, the full
    /// list reaches the fold, so list and detail are the two pages. Nil when
    /// the fold is inactive, runs across, or leaves less than a full list.
    public static func foldedWidth(fold: Fold?, width: CGFloat, besideTask: Bool) -> CGFloat? {
        guard !besideTask, let fold, fold.isActive, fold.direction == .vertical, fold.divides(width),
              fold.span.lowerBound >= fullMinimumWidth
        else { return nil }
        return fold.span.lowerBound
    }

    /// Half open like a book beside a Task: the panes must meet at the fold,
    /// so the list stays aside (`TaskModeColumn`).
    public static func pinsTaskModeAside(fold: Fold?, width: CGFloat, besideTask: Bool) -> Bool {
        guard besideTask, let fold else { return false }
        return fold.isActive && fold.direction == .vertical && fold.divides(width)
    }

    /// Where the edge's touch area goes: the whole edge, or the larger side of
    /// an active fold running across it.
    public static func handleSpan(height: CGFloat, fold: Fold?) -> ClosedRange<CGFloat> {
        Fold.clearSide(of: height, avoiding: fold?.direction == .horizontal ? fold : nil)
    }
}

extension ListColumn {
    /// The state a tab draws. A tab without a rail shows its full list.
    public func shown(hasRail: Bool) -> ListColumn {
        self == .rail && !hasRail ? .full : self
    }

    /// The system's column shows only the full list. The rail draws beside
    /// the detail, inside its column, so the system column is hidden for it.
    public var visibility: NavigationSplitViewVisibility {
        self == .full ? .all : .detailOnly
    }
}
