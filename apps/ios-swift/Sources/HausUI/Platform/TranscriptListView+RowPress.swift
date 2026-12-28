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
            let content = cell.contentView.convert(cell.contentView.bounds, to: nil)
            view?.onLongPress?(
                item,
                content.insetBy(dx: TranscriptMargins.side, dy: 0),
                rowPoint(point, in: cell, of: table)
            )
        }
        press.install(on: table)
        rowPress = press
    }

    /// A table point in the row's `TranscriptRowSpace`.
    private func rowPoint(_ point: CGPoint, in cell: UITableViewCell, of table: UITableView) -> CGPoint {
        let content = cell.contentView.convert(point, from: table)
        return CGPoint(x: content.x - TranscriptMargins.side, y: content.y)
    }

    /// The item a row shows, or nil for the history accessory.
    func item(at indexPath: IndexPath) -> Item? {
        indexPath.row < items.count ? items[items.count - 1 - indexPath.row] : nil
    }
}

extension TranscriptListCoordinator: TranscriptListMetrics {}

#endif
