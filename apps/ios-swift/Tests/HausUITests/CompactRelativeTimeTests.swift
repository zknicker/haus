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

    @Test("A label that has settled on a calendar date never changes again")
    func settledDate() {
        let now = created.addingTimeInterval(604_800)

        #expect(HausCompactRelativeTime.nextChange(for: created, after: now) == nil)
    }
}
