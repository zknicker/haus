import UIKit
import XCTest
@testable import HausUI

/// A row the reader opens in place, and a reveal of one message inside it.
@MainActor
final class TranscriptRowOpeningTests: XCTestCase {
    private typealias Row = TranscriptListBehaviorTests.Row

    func testOpeningARowKeepsItsTopWhereItWasTapped() throws {
        for id in ["m29", "m25"] {
            var items = (0..<30).map { Row(id: "m\($0)", height: 60) }
            let harness = TranscriptListBehaviorTests.Harness(items: items)
            let index = try XCTUnwrap(items.firstIndex { $0.id == id })
            let closed = top(of: index, in: harness)

            items[index] = Row(id: id, height: 400)
            harness.model.topHold = TranscriptTopHold(token: UUID(), id: id)
            harness.model.items = items
            harness.settle()
            XCTAssertEqual(top(of: index, in: harness), closed, accuracy: 1, id)

            items[index] = Row(id: id, height: 60)
            harness.model.topHold = TranscriptTopHold(token: UUID(), id: id)
            harness.model.items = items
            harness.settle()
            XCTAssertEqual(top(of: index, in: harness), closed, accuracy: 1, id)
            XCTAssertEqual(harness.distanceFromNewest(), 0, accuracy: 1, id)
        }
    }

    func testARevealCentersOnePartOfATallRow() {
        var items = (0..<30).map { Row(id: "m\($0)", height: 60) }
        items[10] = Row(id: "m10", height: 1_600)
        let harness = TranscriptListBehaviorTests.Harness(items: items)

        harness.model.reveal = TranscriptReveal(
            token: UUID(), id: "m10", animated: false,
            placement: .part(CGRect(x: 0, y: 1_000, width: 300, height: 100))
        )
        harness.settle()
        harness.model.reveal = TranscriptReveal(
            token: UUID(), id: "m10", animated: false,
            placement: .part(CGRect(x: 0, y: 1_000, width: 300, height: 100))
        )
        harness.settle()

        let table = harness.table
        let middle = top(of: 10, in: harness) - 1_050
        let readable = table.bounds.height - table.contentInset.top - table.contentInset.bottom
        XCTAssertEqual(middle, table.contentInset.top + readable / 2, accuracy: 1)
    }

    func testALandingHoldsWhileTheTableForgetsItsHeights() {
        let items = (0..<30).map { Row(id: "m\($0)", height: $0 == 10 ? 600 : 180) }
        let harness = TranscriptListBehaviorTests.Harness(items: items)
        harness.model.reveal = TranscriptReveal(token: UUID(), id: "m10", animated: false)
        harness.settle()
        let landed = top(of: 10, in: harness)

        harness.table.reloadData()
        harness.settle()

        XCTAssertGreaterThan(harness.distanceFromNewest(), 1_000)
        XCTAssertEqual(top(of: 10, in: harness), landed, accuracy: 1)
    }

    /// The row's visual top above the viewport's bottom.
    private func top(of index: Int, in harness: TranscriptListBehaviorTests.Harness) -> CGFloat {
        let table = harness.table
        let path = IndexPath(row: harness.model.items.count - 1 - index, section: 0)
        return table.rectForRow(at: path).maxY - table.contentOffset.y
    }
}
