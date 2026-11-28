import Foundation
import HausModels
import Observation

/// The list column each tab of each Server last showed, kept on this device
/// per signed-in user beside that Server's launch snapshot. Each tab owns its
/// column: hiding Search's list leaves Home's rail alone, and a tab with no
/// rail never inherits one. It is presentation state and never reaches
/// Server. A tab with nothing kept shows the full list.
@MainActor
@Observable
public final class ListColumnPreference {
    public static let keyPrefix = "haus.listColumn."

    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private let key: String
    public private(set) var columns: [String: [HausTab: ListColumn]]

    public init(userID: String, defaults: UserDefaults = .standard) {
        self.defaults = defaults
        key = Self.keyPrefix + userID
        columns = Self.decode(defaults.object(forKey: key))
    }

    public func column(serverID: String?, tab: HausTab) -> ListColumn {
        serverID.flatMap { columns[$0]?[tab] } ?? .full
    }

    public func save(_ column: ListColumn, serverID: String, tab: HausTab) {
        guard columns[serverID]?[tab] != column else { return }
        columns[serverID, default: [:]][tab] = column
        defaults.set(Self.encode(columns), forKey: key)
    }

    /// Membership loss: that Server's columns go, the others stay.
    public func clear(serverID: String) {
        guard columns.removeValue(forKey: serverID) != nil else { return }
        defaults.set(Self.encode(columns), forKey: key)
    }

    public func clearAll() {
        columns = [:]
        defaults.removeObject(forKey: key)
    }

    /// The property list the defaults hold: Server id to tab name to the
    /// column's name.
    public nonisolated static func encode(_ columns: [String: [HausTab: ListColumn]]) -> [String: [String: String]] {
        columns.mapValues { tabs in
            Dictionary(uniqueKeysWithValues: tabs.map { ($0.key.rawValue, $0.value.rawValue) })
        }
    }

    /// A tab or column this build doesn't know is dropped, so it shows the
    /// full list; so is the older one-column-per-Server shape.
    public nonisolated static func decode(_ stored: Any?) -> [String: [HausTab: ListColumn]] {
        guard let servers = stored as? [String: [String: String]] else { return [:] }
        return servers.compactMapValues { tabs in
            let known = tabs.reduce(into: [HausTab: ListColumn]()) { result, entry in
                guard let tab = HausTab(rawValue: entry.key), let column = ListColumn(rawValue: entry.value) else { return }
                result[tab] = column
            }
            return known.isEmpty ? nil : known
        }
    }
}
