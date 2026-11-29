import CoreGraphics
import SwiftUI
import Testing
@testable import HausUI

@MainActor
struct CaptainTilesGridTests {
    @Test func phonesKeepFourColumns() {
        #expect(CenteredColumnsLayout.columns(in: 362, itemWidth: 63, maxColumns: 4) == 4)
        #expect(CenteredColumnsLayout.columns(in: 335, itemWidth: 63, maxColumns: 4) == 4)
        #expect(CenteredColumnsLayout.columns(in: 290, itemWidth: 63, maxColumns: 4) == 4)
    }

    @Test func aNarrowerColumnDropsAColumnRatherThanCloseTheGap() {
        let columns = CenteredColumnsLayout.columns(in: 280, itemWidth: 63, maxColumns: 4)

        #expect(columns == 3)
        #expect(CGFloat(columns) * 63 + CGFloat(columns - 1) * CenteredColumnsLayout.minimumGap <= 280)
        #expect(CenteredColumnsLayout.columns(in: 120, itemWidth: 63, maxColumns: 4) == 1)
        #expect(CenteredColumnsLayout.columns(in: 0, itemWidth: 63, maxColumns: 4) == 1)
    }

    @Test func accessibilitySizesKeepTheirTwoColumnsWhenTheyFit() {
        #expect(CenteredColumnsLayout.columns(in: 362, itemWidth: 96, maxColumns: 2) == 2)
        #expect(CenteredColumnsLayout.columns(in: 190, itemWidth: 96, maxColumns: 2) == 1)
    }

    @Test func anUnboundedWidthSetsEveryTileInOneRowUpToTheColumnLimit() {
        #expect(CenteredColumnsLayout.columns(in: .infinity, itemWidth: 63, maxColumns: 4) == 4)
        let size = measuredUnbounded(
            CenteredColumnsLayout(maxColumns: 4, itemWidth: 63, spacing: 8, rowSpacing: 20) {
                ForEach(0..<6, id: \.self) { _ in Color.red.frame(height: 10) }
            }
        )
        #expect(size == CGSize(width: 4 * 63 + 3 * CenteredColumnsLayout.minimumGap, height: 40))
    }

    @Test func anUnboundedWidthSetsEveryAvatarCellInOneRow() {
        let size = measuredUnbounded(
            JustifiedColumnsLayout(cell: 44, rowGap: 2) {
                ForEach(0..<3, id: \.self) { _ in Color.red }
            }
        )
        #expect(size == CGSize(width: 132, height: 44))
    }

    private func measuredUnbounded(_ content: some View) -> CGSize {
        var size = CGSize.zero
        let renderer = ImageRenderer(content: UnboundedProposal(measured: { size = $0 }) { content })
        _ = renderer.cgImage
        return size
    }
}

/// Asks its content for its size against an unbounded proposal, as a scroll
/// axis or a `ViewThatFits` probe does, and reports the answer.
private struct UnboundedProposal: Layout {
    let measured: (CGSize) -> Void

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let size = subviews.first?.sizeThatFits(.infinity) ?? .zero
        measured(size)
        return size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}
