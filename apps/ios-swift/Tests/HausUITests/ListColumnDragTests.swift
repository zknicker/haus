import HausModels
import Testing
@testable import HausUI

struct ListColumnDragTests {
    @Test func theColumnChangesStateTheMomentTheEdgeCrossesASnapWidth() {
        var drag = ListColumnDrag(from: .full, startEdge: 330)

        drag.move(to: 330, hasRail: true)
        #expect(drag.live == .full)
        drag.move(to: 220, hasRail: true)
        #expect(drag.live == .full)
        drag.move(to: 190, hasRail: true)
        #expect(drag.live == .rail)
        drag.move(to: 30, hasRail: true)
        #expect(drag.live == .hidden)
        drag.move(to: 260, hasRail: true)
        #expect(drag.live == .full)
        #expect(drag.startEdge == 330)
    }

    @Test func aFingerRestingOnASnapWidthKeepsTheStateItShows() {
        var drag = ListColumnDrag(from: .full, startEdge: 330)

        drag.move(to: 203, hasRail: true)
        #expect(drag.live == .full)
        drag.move(to: 197, hasRail: true)
        #expect(drag.live == .full)
        drag.move(to: 191, hasRail: true)
        #expect(drag.live == .rail)
        drag.move(to: 203, hasRail: true)
        #expect(drag.live == .rail)
        drag.move(to: 209, hasRail: true)
        #expect(drag.live == .full)
    }

    @Test func theRailWidensToTheFullListOrHides() {
        var widening = ListColumnDrag(from: .rail, startEdge: ListColumnLayout.railWidth)
        widening.move(to: 150, hasRail: true)
        #expect(widening.live == .rail)
        widening.move(to: 240, hasRail: true)
        #expect(widening.live == .full)

        var hiding = ListColumnDrag(from: .rail, startEdge: ListColumnLayout.railWidth)
        hiding.move(to: 38, hasRail: true)
        #expect(hiding.live == .rail)
        hiding.move(to: 20, hasRail: true)
        #expect(hiding.live == .hidden)
    }

    @Test func aTabWithoutARailGoesStraightFromTheFullListToHidden() {
        var drag = ListColumnDrag(from: .full, startEdge: 330)

        drag.move(to: 150, hasRail: false)
        #expect(drag.live == .hidden)
        drag.move(to: 260, hasRail: false)
        #expect(drag.live == .full)
    }

    @Test func aJumpAcrossTwoSnapWidthsLandsWhereTheEdgeIs() {
        var drag = ListColumnDrag(from: .full, startEdge: 330)

        drag.move(to: 36, hasRail: true)
        #expect(drag.live == .hidden)
    }
}
