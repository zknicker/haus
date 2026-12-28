import Foundation

/// One restricted site: Agents open this domain only on this device.
public struct BrowserSite: Decodable, Hashable, Identifiable, Sendable {
    public let domain: String
    public let computerID: String

    public var id: String { domain }

    public init(domain: String, computerID: String) {
        self.domain = domain
        self.computerID = computerID
    }

    enum CodingKeys: String, CodingKey {
        case domain
        case computerID = "computerId"
    }
}

/// `browserSiteDomainSchema`: trimmed, lowercase, and a full domain name.
public enum BrowserSiteDomain {
    public static func normalized(_ entry: String) -> String? {
        let domain = entry.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let name = #/(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}/#
        guard domain.utf8.count <= 253, domain.wholeMatch(of: name) != nil else { return nil }
        return domain
    }
}

/// `browser.setSite`: the device a site moves to, or nil to remove it, and the
/// device the reader last saw it on.
public struct SetBrowserSiteInput: Encodable, Equatable, Sendable {
    public let serverID: String
    public let domain: String
    public let previous: String?
    public let computerID: String?

    public init(serverID: String, domain: String, previous: String?, computerID: String?) {
        self.serverID = serverID
        self.domain = domain
        self.previous = previous
        self.computerID = computerID
    }

    enum CodingKeys: String, CodingKey {
        case domain, previous
        case serverID = "serverId"
        case computerID = "computerId"
    }

    /// The Server requires both device ids, null included.
    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(serverID, forKey: .serverID)
        try container.encode(domain, forKey: .domain)
        try container.encode(previous, forKey: .previous)
        try container.encode(computerID, forKey: .computerID)
    }
}

public struct BrowserSiteIconInput: Encodable, Equatable, Sendable {
    public let serverID: String
    public let domain: String
    public let computerID: String

    public init(serverID: String, site: BrowserSite) {
        self.serverID = serverID
        domain = site.domain
        computerID = site.computerID
    }

    enum CodingKeys: String, CodingKey {
        case domain
        case serverID = "serverId"
        case computerID = "computerId"
    }
}

/// A site's favicon, sent as a base64 data URL.
public struct BrowserSiteIcon: Decodable, Equatable, Sendable {
    public let data: Data

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let url = try container.decode(String.self)
        guard url.hasPrefix("data:image/"),
              let marker = url.range(of: ";base64,"),
              let data = Data(base64Encoded: String(url[marker.upperBound...]))
        else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Not an image data URL.")
        }
        self.data = data
    }
}

public enum BrowserSiteProcedures {
    public static let list = HausProcedure<ServerScopeInput, [BrowserSite]>.query("browser.listSites")
    public static let set = HausProcedure<SetBrowserSiteInput, [BrowserSite]>.mutation("browser.setSite")
    public static let icon = HausProcedure<BrowserSiteIconInput, BrowserSiteIcon>.query("browser.siteIcon")
}
