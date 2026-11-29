import Foundation
import Testing
@testable import HausUI

@Suite("Compact relative time")
struct CompactRelativeTimeTests {
    private let created = Date(timeIntervalSince1970: 1_800_000_000)

    @Test("Each next change is the first instant the label reads differently")
    func nextChangeFlipsTheLabel() throws {
        for elapsed in [0, 30, 59, 60, 599, 3_599, 3_600, 7_000, 86_399, 86_400, 500_000] {
            let now = created.addingTimeInterval(TimeInterval(elapsed))
            let next = try #require(HausCompactRelativeTime.nextChange(for: created, after: now))
            let label = HausCompactRelativeTime.label(for: created, now: now)

            #expect(next > now)
            #expect(HausCompactRelativeTime.label(for: created, now: next.addingTimeInterval(-0.5)) == label)
            #expect(HausCompactRelativeTime.label(for: created, now: next) != label)
        }
    }

    @Test("A row under an hour old redraws every five minutes, lands its hour flip on time, then hourly")
    func youngRowRedraws() {
        let now = created.addingTimeInterval(30)

        let redraws = HausCompactRelativeTime.redraws(for: [created], from: now, limit: 24)
        let gaps = zip(redraws.instants, redraws.instants.dropFirst()).map { $1.timeIntervalSince($0) }

        #expect(redraws.instants.count == 24)
        #expect(!redraws.isSettled)
        #expect(redraws.instants.count(where: { $0 < now.addingTimeInterval(3_600) }) == 13)
        #expect(gaps.allSatisfy { $0 >= 270 })
        #expect(gaps.suffix(10).allSatisfy { $0 == 3_600 })
        #expect(HausCompactRelativeTime.label(for: created, now: redraws.instants[12]) == "1h")
    }

    @Test("Rows past an hour redraw only when a label changes, and settle once every age is a date")
    func olderRowsRedraws() {
        let now = created.addingTimeInterval(7_200)

        let redraws = HausCompactRelativeTime.redraws(for: [created], from: now, limit: 100)
        let labels = redraws.instants.map { HausCompactRelativeTime.label(for: created, now: $0) }

        #expect(redraws.isSettled)
        #expect(redraws.instants.count == 29)
        #expect(Set(labels).count == labels.count)
    }

    @Test("A widget with only settled ages draws once")
    func settledRowsDrawOnce() {
        let now = created.addingTimeInterval(700_000)

        let redraws = HausCompactRelativeTime.redraws(for: [created], from: now, limit: 24)

        #expect(redraws.instants == [now])
        #expect(redraws.isSettled)
    }

    @Test("A label that has settled on a calendar date never changes again")
    func settledDate() {
        let now = created.addingTimeInterval(604_800)

        #expect(HausCompactRelativeTime.nextChange(for: created, after: now) == nil)
    }
}
