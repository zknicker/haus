#if canImport(UIKit)
import UIKit

extension TranscriptListCoordinator {
    // MARK: Long press

    func installRowPress(on table: UITableView) {
        let press = TranscriptRowPress()
        press.onHoldChange = { [weak self, weak table] indexPath, point in
            guard let self else { return }
            guard let table, let indexPath, let cell = table.cellForRow(at: indexPath) else {
                view?.onHoldChange?(nil, .zero)
                return
            }
            view?.onHoldChange?(item(at: indexPath), rowPoint(point, in: cell, of: table))
        }
        press.onPress = { [weak self, weak table] indexPath, point in
            guard let self, let table, let item = item(at: indexPath), let cell = table.cellForRow(at: indexPath)
            else { return }
            view?.onLongPress?(
                item,
                cell.contentView.convert(cell.transcriptRowRect, to: nil),
                rowPoint(point, in: cell, of: table)
            )
        }
        press.install(on: table)
        rowPress = press
    }

    /// A table point in the row's `TranscriptRowSpace`.
    private func rowPoint(_ point: CGPoint, in cell: UITableViewCell, of table: UITableView) -> CGPoint {
        let content = cell.contentView.convert(point, from: table)
        return CGPoint(x: content.x - cell.transcriptRowRect.minX, y: content.y)
    }

    /// The item a row shows, or nil for the history accessory.
    func item(at indexPath: IndexPath) -> Item? {
        indexPath.row < items.count ? items[items.count - 1 - indexPath.row] : nil
    }
}

extension TranscriptListCoordinator: TranscriptListMetrics {}

extension UITableViewCell {
    /// Where the hosted row lies in `contentView`: inside the side safe area
    /// and the transcript's margins.
    var transcriptRowRect: CGRect {
        contentView.bounds.inset(by: UIEdgeInsets(
            top: 0,
            left: safeAreaInsets.left + TranscriptMargins.side,
            bottom: 0,
            right: safeAreaInsets.right + TranscriptMargins.side
        ))
    }
}

#endif
