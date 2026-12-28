import CoreGraphics
import HausModels
@testable import HausUI
import Testing

struct BrowserSettingsTests {
    private let mini = SettingsComputer(
        id: "cmp_1", name: "Mac mini", health: "Online", isHealthy: true, system: "Mac", version: "v1"
    )
    private let github = BrowserSite(domain: "github.com", computerID: "cmp_1")

    @Test func nothingShowsUntilTheSitesLoad() {
        let loading = BrowserSitesPresentation(sites: nil, devices: [mini], canManage: true)
        #expect(loading.body == .blank)
        #expect(!loading.offersAdd)
        #expect(BrowserSitesPresentation(sites: [], devices: nil, canManage: true).body == .blank)
    }

    @Test func anEmptyListSaysWhy() {
        #expect(body([], devices: [mini]) == .note("No restricted sites"))
        #expect(body([], devices: []) == .note("Attach a device to restrict sites."))
        #expect(body([], devices: [], canManage: false) == .note("No restricted sites"))
    }

    @Test func aFailedReadSaysWhichOne() {
        #expect(BrowserSitesPresentation(sites: nil, devices: nil, canManage: true, sitesFailed: true, devicesFailed: true)
            .body == .note("Couldn’t load site restrictions."))
        #expect(BrowserSitesPresentation(sites: [], devices: nil, canManage: true, devicesFailed: true)
            .body == .note("Couldn’t load devices."))
    }

    @Test func loadedSitesStayUpWhenARefreshFails() {
        let stale = BrowserSitesPresentation(sites: [github], devices: [mini], canManage: true, sitesFailed: true)
        #expect(stale.body == .sites([github]))
    }

    @Test func onlyAManagerWithADeviceCanAdd() {
        #expect(BrowserSitesPresentation(sites: [], devices: [mini], canManage: true).canAdd)
        let noDevice = BrowserSitesPresentation(sites: [], devices: [], canManage: true)
        #expect(noDevice.offersAdd)
        #expect(!noDevice.canAdd)
        #expect(!BrowserSitesPresentation(sites: [], devices: [mini], canManage: false).offersAdd)
    }

    @Test func aSiteNamesItsDevice() {
        #expect(device([mini]) == "Mac mini")
        #expect(device([]) == "Unavailable device")
        #expect(device(nil) == nil)
        #expect(device([], canManage: false) == "Assigned device")
    }

    @Test func aOneToneTransparentIconInvertsWhereItWouldVanish() {
        let clear: [UInt8] = [0, 0, 0, 0]
        #expect(SiteIconContrast(rgba: clear + [20, 20, 20, 255]) == .invertsInDark)
        #expect(SiteIconContrast(rgba: clear + [250, 250, 250, 255]) == .invertsInLight)
        #expect(SiteIconContrast(rgba: clear + [125, 125, 125, 128]) == .invertsInLight)
        #expect(SiteIconContrast(rgba: clear + [220, 40, 40, 255]) == .asDrawn)
        #expect(SiteIconContrast(rgba: [20, 20, 20, 255]) == .asDrawn)
        #expect(SiteIconContrast(rgba: clear) == .asDrawn)
    }

    private func body(
        _ sites: [BrowserSite], devices: [SettingsComputer], canManage: Bool = true
    ) -> BrowserSitesPresentation.Body {
        BrowserSitesPresentation(sites: sites, devices: devices, canManage: canManage).body
    }

    private func device(_ devices: [SettingsComputer]?, canManage: Bool = true) -> String? {
        BrowserSitesPresentation(sites: [github], devices: devices, canManage: canManage).deviceName(for: github)
    }
}
