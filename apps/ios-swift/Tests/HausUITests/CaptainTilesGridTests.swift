import CoreGraphics
import Testing
@testable import HausUI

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
}
