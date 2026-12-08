import CoreGraphics
import Testing
@testable import HausUI

struct CaptainTilesGridTests {
    @Test func phonesFitFourTilesAtTheDefaultTextSize() {
        #expect(CaptainTileFlow.columns(in: 353, itemWidth: 64, gap: 16) == 4)
        #expect(CaptainTileFlow.columns(in: 335, itemWidth: 64, gap: 16) == 4)
    }

    @Test func aTileNeverCrowdsItsNeighbourBelowTheGap() {
        let columns = CaptainTileFlow.columns(in: 300, itemWidth: 64, gap: 16)

        #expect(columns == 3)
        #expect(CGFloat(columns) * 64 + CGFloat(columns - 1) * 16 <= 300)
    }

    @Test func theDenseColumnFitsDesktopsFourTiles() {
        #expect(CaptainTileFlow.columns(in: 306, itemWidth: 56, gap: 16) == 4)
    }

    @Test func aNarrowWidthStillHoldsOneTile() {
        #expect(CaptainTileFlow.columns(in: 20, itemWidth: 64, gap: 16) == 1)
        #expect(CaptainTileFlow.columns(in: 0, itemWidth: 64, gap: 16) == 1)
    }
}
