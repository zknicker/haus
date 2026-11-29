import HausModels
import Testing
@testable import HausUI

struct ListColumnSyncTests {
    @Test func aDriftRemountsTheSplitOnceForEachColumnShown() {
        var sync = SplitColumnSync()

        sync.drifted(from: .rail)
        sync.drifted(from: .rail)

        #expect(sync.epoch == 1)

        sync.shownChanged()
        sync.drifted(from: .hidden)

        #expect(sync.epoch == 2)
    }

    @Test func aSystemThatInsistsNeverLoops() {
        var sync = SplitColumnSync()

        for _ in 0..<5 { sync.drifted(from: .full) }

        #expect(sync.epoch == 1)
    }

    @Test func aRailKeepsItsMarksWhereItFirstDrewThem() {
        let placed = RailOrder.kept(["product", "all", "ops"], placed: [])

        #expect(placed == ["product", "all", "ops"])
        #expect(RailOrder.kept(["ops", "product", "all"], placed: placed) == ["product", "all", "ops"])
        #expect(RailOrder.kept(["new", "ops", "all"], placed: placed) == ["all", "ops", "new"])
    }

    @Test func aFoldableIPhoneKeepsStockBarsInEveryPose() {
        #expect(ShellChrome(barsAreVertical: false, isRegularWidth: false) == .custom)
        #expect(ShellChrome(barsAreVertical: false, isRegularWidth: false, isFoldable: true) == .stock)
        #expect(ShellChrome(barsAreVertical: true, isRegularWidth: false) == .stock)
        #expect(ShellChrome(barsAreVertical: false, isRegularWidth: true) == .stock)
    }
}
