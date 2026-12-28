#if canImport(UIKit)
import UIKit

/// A row's visual top, measured against the viewport before an update.
struct TranscriptHeldTop {
    let itemID: String
    let viewportOffset: CGFloat
}

extension TranscriptListCoordinator {
    /// Reads the row before the update resizes it, once per hold.
    func captureTopHold(_ hold: TranscriptTopHold?, in table: UITableView) -> TranscriptHeldTop? {
        guard let hold, hold.token != handledTopHoldToken else { return nil }
        handledTopHoldToken = hold.token
        guard let rect = rect(of: hold.id, in: table) else { return nil }
        endSettling()
        followedTopItemID = nil
        return TranscriptHeldTop(itemID: hold.id, viewportOffset: rect.maxY - table.contentOffset.y)
    }

    /// Repeats until the row stops moving: a row that closes brings in
    /// neighbours UIKit has only estimated, and measuring them moves it again.
    func restore(_ top: TranscriptHeldTop, in table: UITableView) {
        isReapplyingAnchor = true
        defer { isReapplyingAnchor = false }
        for _ in 0..<4 {
            table.layoutIfNeeded()
            guard let rect = rect(of: top.itemID, in: table) else { return }
            let oldest = table.contentSize.height - table.bounds.height + table.contentInset.bottom
            let rest = restingOffset(table)
            let offset = max(rest, min(rect.maxY - top.viewportOffset, max(rest, oldest)))
            heldAnchor = (TranscriptScrollAnchor(itemID: top.itemID, viewportOffset: rect.minY - offset), offset)
            guard abs(table.contentOffset.y - offset) > 0.25 else { return }
            table.contentOffset = CGPoint(x: 0, y: offset)
        }
    }

    private func rect(of itemID: String, in table: UITableView) -> CGRect? {
        items.lastIndex { $0.id == itemID }.map {
            table.rectForRow(at: IndexPath(row: items.count - 1 - $0, section: 0))
        }
    }
}

#endif
