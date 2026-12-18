import Foundation
import HausAppModel
import HausModels
import HausTransport

/// Token counts the Server's daily ledger keeps for one Agent, runtime and model.
/// Input already includes cached input; processed tokens are input plus output.
package struct TokenTotals: Codable, Equatable, Sendable {
    package var cacheReadTokens = 0
    package var cacheWriteTokens = 0
    package var inputTokens = 0
    package var outputTokens = 0
    package var totalTokens = 0

    package init() {}

    package var freshInput: Int { max(0, inputTokens - cacheReadTokens) }
    package var cacheHitRate: Double { inputTokens > 0 ? Double(cacheReadTokens) / Double(inputTokens) : 0 }

    mutating func add(_ other: TokenTotals) {
        cacheReadTokens += other.cacheReadTokens
        cacheWriteTokens += other.cacheWriteTokens
        inputTokens += other.inputTokens
        outputTokens += other.outputTokens
        totalTokens += other.totalTokens
    }
}

/// One row of `stats.live`'s 90-day token ledger.
package struct TokenUsageDay: Decodable, Equatable, Sendable {
    package let agentID: String
    package let agentName: String
    package let date: String
    package let modelID: String
    package let runtimeID: String
    package let totals: TokenTotals

    private enum CodingKeys: String, CodingKey {
        case agentID = "agentId", agentName, date, modelID = "modelId", runtimeID = "runtimeId"
    }

    package init(from decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        agentID = try container.decode(String.self, forKey: .agentID)
        agentName = try container.decode(String.self, forKey: .agentName)
        date = try container.decode(String.self, forKey: .date)
        modelID = try container.decode(String.self, forKey: .modelID)
        runtimeID = try container.decode(String.self, forKey: .runtimeID)
        totals = try TokenTotals(from: decoder)
    }
}

package enum UsageRange: Int, CaseIterable, Sendable {
    case week = 7, month = 30, quarter = 90
}

/// What the Usage dialog shows for one range and Agent scope, built from the
/// Server's ledger exactly as the Settings Usage page builds it.
package struct UsageView: Equatable, Sendable {
    package struct Captain: Equatable, Sendable {
        package let id: String
        package let name: String
        package var totals: TokenTotals
    }

    package struct Configuration: Equatable, Sendable {
        package let agentName: String
        package let runtimeID: String
        package let modelID: String
        package var totals: TokenTotals
    }

    package let range: UsageRange
    /// Every Captain on the roster plus any seen only in usage, most processed first.
    package let captains: [Captain]
    package let selected: Captain?
    package let totals: TokenTotals
    /// Processed tokens per UTC day, oldest first, one entry per day in the range.
    package let daily: [Int]
    package let configurations: [Configuration]

    package init(_ days: [TokenUsageDay], roster: [AgentSummary], range: UsageRange,
                 agentID: String?, now: Date = .now) {
        let dates = UsageView.dates(through: now, count: range.rawValue)
        let start = dates.first ?? "", end = dates.last ?? ""
        let inRange = days.filter { $0.date >= start && $0.date <= end }
        var captains = roster.map { Captain(id: $0.id, name: $0.displayName, totals: .init()) }
        for day in inRange {
            if let index = captains.firstIndex(where: { $0.id == day.agentID }) {
                captains[index].totals.add(day.totals)
            } else {
                captains.append(Captain(id: day.agentID, name: day.agentName, totals: day.totals))
            }
        }
        captains.sort {
            $0.totals.totalTokens != $1.totals.totalTokens
                ? $0.totals.totalTokens > $1.totals.totalTokens
                : $0.name.localizedStandardCompare($1.name) == .orderedAscending
        }
        let selected = captains.first { $0.id == agentID }
        let scoped = selected.map { chosen in inRange.filter { $0.agentID == chosen.id } } ?? inRange
        var totals = TokenTotals()
        var perDay: [String: Int] = [:]
        var configurations: [Configuration] = []
        for day in scoped {
            totals.add(day.totals)
            perDay[day.date, default: 0] += day.totals.totalTokens
            if let index = configurations.firstIndex(where: {
                $0.agentName == day.agentName && $0.runtimeID == day.runtimeID && $0.modelID == day.modelID
            }) {
                configurations[index].totals.add(day.totals)
            } else {
                configurations.append(.init(agentName: day.agentName, runtimeID: day.runtimeID,
                    modelID: day.modelID, totals: day.totals))
            }
        }
        self.range = range
        self.captains = captains
        self.selected = selected
        self.totals = totals
        daily = dates.map { perDay[$0] ?? 0 }
        self.configurations = configurations.sorted { $0.totals.totalTokens > $1.totals.totalTokens }
    }

    static func dates(through now: Date, count: Int) -> [String] {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let today = calendar.startOfDay(for: now)
        let format = Date.ISO8601FormatStyle(timeZone: calendar.timeZone).year().month().day()
        return (0..<count).reversed().compactMap { offset in
            calendar.date(byAdding: .day, value: -offset, to: today)?.formatted(format)
        }
    }
}

/// The Server's ledger and Captain roster read together for the current Server.
package struct UsageLedger: Sendable {
    package let days: [TokenUsageDay]
    package let roster: [AgentSummary]
}

extension Conversation {
    package func tokenUsage() async throws -> UsageLedger {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let input = ServerScopeInput(serverID: ticket.serverID)
        async let usageRead: ServerUsage = client.query("stats.live", input: input)
        let roster: [AgentSummary] = try await client.query("agent.list", input: input)
        let usage = try await usageRead
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        return UsageLedger(days: usage.tokenUsage.breakdown, roster: roster)
    }
}

private struct ServerUsage: Decodable, Sendable {
    struct Ledger: Decodable, Sendable { let breakdown: [TokenUsageDay] }
    let tokenUsage: Ledger
}
