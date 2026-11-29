import HausModels
import SwiftUI
import Testing
@testable import HausUI

struct ListColumnLayoutTests {
    @Test func anEdgeNarrowerThanTheSnapWidthTakesTheRailAndNarrowerStillHidesTheColumn() {
        #expect(ListColumnLayout.released(at: 330, hasRail: true) == .full)
        #expect(ListColumnLayout.released(at: 200, hasRail: true) == .full)
        #expect(ListColumnLayout.released(at: 199, hasRail: true) == .rail)
        #expect(ListColumnLayout.released(at: 40, hasRail: true) == .rail)
        #expect(ListColumnLayout.released(at: 39, hasRail: true) == .hidden)
        #expect(ListColumnLayout.released(at: -50, hasRail: true) == .hidden)
    }

    @Test func aTabWithoutARailIsFullOrHidden() {
        #expect(ListColumnLayout.released(at: 200, hasRail: false) == .full)
        #expect(ListColumnLayout.released(at: 120, hasRail: false) == .hidden)
        #expect(ListColumn.rail.shown(hasRail: false) == .full)
        #expect(ListColumn.rail.shown(hasRail: true) == .rail)
        #expect(ListColumn.hidden.shown(hasRail: false) == .hidden)
    }

    @Test func eachStateHasItsEdge() {
        #expect(ListColumnLayout.edge(of: .full, fullWidth: 330) == 330)
        #expect(ListColumnLayout.edge(of: .rail, fullWidth: 330) == ListColumnLayout.railWidth)
        #expect(ListColumnLayout.edge(of: .hidden, fullWidth: 330) == 0)
    }

    @Test func aDraggedEdgeFollowsTheFingerAndResistsPastTheFullList() {
        #expect(ListColumnLayout.drawnEdge(finger: 150, width: 900) == 150)
        #expect(ListColumnLayout.drawnEdge(finger: ListColumnLayout.fullWidth + 30, width: 900) == ListColumnLayout.fullWidth + 10)
        #expect(ListColumnLayout.drawnEdge(finger: -20, width: 900) == 0)
        #expect(ListColumnLayout.drawnEdge(finger: 3000, width: 900) == 900)
    }

    /// The rail's 44 pt marks end 4 pt inside its 52 pt edge, so a tap on a
    /// mark's trailing side never lands on the edge.
    @Test func theEdgeTakesAFingerPastItButLeavesTheColumnsControlsTheirTaps() {
        #expect(ListColumnLayout.handleRange(anchor: 330) == 326...346)
        #expect(ListColumnLayout.handleRange(anchor: ListColumnLayout.railWidth) == 48...68)
        #expect(ListColumnLayout.handleRange(anchor: ListColumnLayout.railWidth).lowerBound
            >= (ListColumnLayout.railWidth + HausDensity.hitTarget) / 2)
    }

    @Test func aHiddenColumnDragsBackFromTheStripInsideTheLeadingEdge() {
        #expect(ListColumnLayout.handleRange(anchor: 0) == 0...16)
        #expect(ListColumnLayout.released(at: 120, hasRail: true) == .rail)
        #expect(ListColumnLayout.released(at: 240, hasRail: true) == .full)
    }

    @Test func theSystemColumnShowsOnlyTheFullList() {
        #expect(ListColumn.full.visibility == .all)
        #expect(ListColumn.rail.visibility == .detailOnly)
        #expect(ListColumn.hidden.visibility == .detailOnly)
    }
}
