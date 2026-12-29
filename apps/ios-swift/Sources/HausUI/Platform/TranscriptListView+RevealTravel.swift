#if canImport(UIKit)
import QuartzCore
import UIKit

/// The travel that centers a message already in the transcript.
///
/// UIKit's `scrollToRow(animated:)` fixes its destination when it starts, from
/// heights the table has only estimated for the rows in between. Laying those
/// rows out on the way moves the message, and the scroll stops short of it. So
/// each frame reads where the message is now, on the curve every settle rides.
extension TranscriptListCoordinator {
    func travelToReveal(itemID: String, in table: UITableView) {
        guard let home = centeredOffset(ofItem: itemID, in: table) else { return }
        let distance = table.contentOffset.y - home
        let start = CACurrentMediaTime()
        revealLink = TranscriptSettleLink { [weak self, weak table] time in
            guard let self, let table, let home = centeredOffset(ofItem: itemID, in: table) else { return false }
            let elapsed = time - start
            let remaining = distance * CGFloat(1 - TranscriptSettleTravel.progress(elapsed: elapsed))
            table.contentOffset.y = home + remaining
            guard elapsed >= TranscriptSettleTravel.duration else { return true }
            landReveal(itemID: itemID, in: table)
            return false
        }
    }

    func endRevealTravel() {
        revealLink?.invalidate()
        revealLink = nil
    }

    /// The rows around the message size themselves as it arrives, so it is
    /// centered against their real heights and held there.
    private func landReveal(itemID: String, in table: UITableView) {
        endRevealTravel()
        guard let index = items.lastIndex(where: { $0.id == itemID }) else { return }
        table.layoutIfNeeded()
        if let home = centeredOffset(ofItem: itemID, in: table) { table.contentOffset.y = home }
        holdLanding(onRow: items.count - 1 - index, table: table)
        noteRestingAnchor(table)
        scheduleNearNewestSync(table)
    }

    private func centeredOffset(ofItem itemID: String, in table: UITableView) -> CGFloat? {
        guard let index = items.lastIndex(where: { $0.id == itemID }) else { return nil }
        let inset = table.contentInset
        let visible = table.bounds.height - inset.top - inset.bottom
        let row = table.rectForRow(at: IndexPath(row: items.count - 1 - index, section: 0))
        let furthest = table.contentSize.height - table.bounds.height + inset.bottom
        return max(-inset.top, min(row.midY - inset.top - visible / 2, furthest))
    }
}

#endif
