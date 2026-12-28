import Foundation
import HausModels
import HausTransport
import Observation

/// The Server's restricted sites (`browser.listSites`), and changing them.
/// Absent until the first read lands.
@MainActor
@Observable
public final class BrowserSitesModel {
    public private(set) var sites: [BrowserSite]?

    @ObservationIgnored let client: TRPCClient
    @ObservationIgnored let scope: ServerScope
    @ObservationIgnored private var reads = ReadSequence<WholeList>()

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    public func reset() {
        sites = nil
        reads.reset()
    }

    public func reload() async throws {
        let read = try beginRead()
        let loaded = try await client.call(BrowserSiteProcedures.list, ServerScopeInput(serverID: read.serverID))
        land(loaded, for: read)
    }

    public func beginRead() throws -> ScopedRead<WholeList> {
        try reads.begin(.all, in: scope)
    }

    @discardableResult
    public func land(_ loaded: [BrowserSite], for read: ScopedRead<WholeList>) -> Bool {
        guard scope.accepts(read, in: reads) else { return false }
        if sites != loaded { sites = loaded }
        return true
    }

    /// The site's favicon, or nil when its device cannot supply one.
    public func icon(for site: BrowserSite) async -> Data? {
        guard let serverID = scope.serverID else { return nil }
        let input = BrowserSiteIconInput(serverID: serverID, site: site)
        return try? await client.call(BrowserSiteProcedures.icon, input).data
    }

    /// Restricts a site the list does not hold yet.
    public func add(_ entry: String, computerID: String) async throws {
        guard let domain = BrowserSiteDomain.normalized(entry) else { throw Self.invalidDomain }
        try await write(domain: domain, previous: nil, computerID: computerID)
    }

    /// Moves a site to another device, or removes it with no device.
    public func change(_ site: BrowserSite, computerID: String?) async throws {
        try await write(domain: site.domain, previous: site.computerID, computerID: computerID)
    }

    private func write(domain: String, previous: String?, computerID: String?) async throws {
        let ticket = try scope.requireTicket()
        let input = SetBrowserSiteInput(
            serverID: ticket.serverID,
            domain: domain,
            previous: previous,
            computerID: computerID
        )
        do {
            let saved = try await client.call(BrowserSiteProcedures.set, input)
            settle(saved, ticket: ticket)
        } catch {
            Task { [weak self] in try? await self?.reload() }
            throw Self.refusal(for: error)
        }
    }

    /// Lands the list a write answered with, over any read still in flight.
    func settle(_ saved: [BrowserSite], ticket: ServerTicket) {
        guard scope.isCurrent(ticket), let read = try? beginRead() else { return }
        land(saved, for: read)
    }

    nonisolated static let invalidDomain = ServerRefusal(message: "Enter a domain like example.com.")

    nonisolated static func refusal(for error: any Error) -> ServerRefusal {
        switch error as? TRPCError {
        case let refused? where refused.domainCode == "BAD_REQUEST": invalidDomain
        case let refused? where refused.domainCode == "CONFLICT": ServerRefusal(message: refused.message)
        default: ServerRefusal(message: "Couldn’t update site restrictions.")
        }
    }
}
