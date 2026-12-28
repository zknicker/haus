import Foundation
import HausModels

/// The restricted sites Browser shows, with the reads and writes behind them.
public struct SettingsBrowserContent: Sendable {
    /// `browser.listSites`; nil until it has loaded.
    public let sites: [BrowserSite]?
    public let reloadSites: @MainActor () async throws -> Void
    public let reloadDevices: @MainActor () async throws -> Void
    public let add: @MainActor (_ domain: String, _ deviceID: String) async throws -> Void
    /// Moves a site to a device, or removes it with none.
    public let change: @MainActor (_ site: BrowserSite, _ deviceID: String?) async throws -> Void
    public let loadIcon: @MainActor (BrowserSite) async -> Data?

    public init(
        sites: [BrowserSite]?,
        reloadSites: @escaping @MainActor () async throws -> Void,
        reloadDevices: @escaping @MainActor () async throws -> Void,
        add: @escaping @MainActor (_ domain: String, _ deviceID: String) async throws -> Void,
        change: @escaping @MainActor (_ site: BrowserSite, _ deviceID: String?) async throws -> Void,
        loadIcon: @escaping @MainActor (BrowserSite) async -> Data?
    ) {
        self.sites = sites
        self.reloadSites = reloadSites
        self.reloadDevices = reloadDevices
        self.add = add
        self.change = change
        self.loadIcon = loadIcon
    }

    static func fixture(sites: [BrowserSite]?) -> SettingsBrowserContent {
        SettingsBrowserContent(
            sites: sites,
            reloadSites: {},
            reloadDevices: {},
            add: { _, _ in },
            change: { _, _ in },
            loadIcon: { _ in nil }
        )
    }

    public static var preview: SettingsBrowserContent { fixture(sites: SettingsFixtures.restrictedSites) }
}

/// What the Browser page says for what has loaded so far.
struct BrowserSitesPresentation: Equatable {
    enum Body: Equatable {
        case blank
        case note(String)
        case sites([BrowserSite])
    }

    let sites: [BrowserSite]?
    let devices: [SettingsComputer]?
    let canManage: Bool
    var sitesFailed = false
    var devicesFailed = false

    var body: Body {
        if let sites, !sites.isEmpty { return .sites(sites) }
        if sitesFailed { return .note("Couldn’t load site restrictions.") }
        guard sites != nil else { return .blank }
        if devicesFailed { return .note("Couldn’t load devices.") }
        guard canManage else { return .note("No restricted sites") }
        guard let devices else { return .blank }
        return .note(devices.isEmpty ? "Attach a device to restrict sites." : "No restricted sites")
    }

    var offersAdd: Bool { canManage && sites != nil }
    var canAdd: Bool { offersAdd && devices?.isEmpty == false }

    /// The assigned device's name, or nil while the devices are loading.
    func deviceName(for site: BrowserSite) -> String? {
        if let device = devices?.first(where: { $0.id == site.computerID }) { return device.name }
        if !canManage { return "Assigned device" }
        return devices == nil && !devicesFailed ? nil : "Unavailable device"
    }
}

extension SettingsFixtures {
    public static let restrictedSites = [
        BrowserSite(domain: "linkedin.com", computerID: "computer-preview"),
        BrowserSite(domain: "mail.google.com", computerID: "computer-removed"),
    ]
}
