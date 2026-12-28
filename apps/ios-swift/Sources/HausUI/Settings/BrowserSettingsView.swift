import HausModels
import SwiftUI

/// The sites Agents open only on one device. Owners and Admins add, move and
/// remove them; everyone else reads them.
struct BrowserSettingsView: View {
    let browser: SettingsBrowserContent
    let devices: [SettingsComputer]?
    let canManage: Bool

    @State private var sitesFailed = false
    @State private var devicesFailed = false
    @State private var isAdding = false
    @State private var isSaving = false
    @State private var removing: BrowserSite?
    @State private var failure = ""
    @State private var showsFailure = false
    @ScaledMetric(relativeTo: .body) private var addIconSide: CGFloat = 20

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                header
                if presentation.body != .blank {
                    SettingsListGroup { card }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 28)
        }
        .scrollIndicators(.hidden)
        .background(HausPlatformColor.canvas)
        .navigationTitle("Browser")
        .hausInlineNavigationTitle()
        .task { await load() }
        .refreshable { await load() }
        .sheet(isPresented: $isAdding) {
            AddBrowserSiteView(devices: devices ?? [], add: browser.add)
        }
        .alert(failure, isPresented: $showsFailure) {}
    }

    private var presentation: BrowserSitesPresentation {
        BrowserSitesPresentation(
            sites: browser.sites,
            devices: devices,
            canManage: canManage,
            sitesFailed: sitesFailed,
            devicesFailed: devicesFailed
        )
    }

    private var header: some View {
        HStack(spacing: 8) {
            SectionCountLabel("Site restrictions")
            Spacer(minLength: 8)
            if presentation.offersAdd {
                Button { isAdding = true } label: {
                    HausIcon(.plus, size: addIconSide, weight: 1.8)
                        .foregroundStyle(HausPlatformColor.ink)
                        .frame(minWidth: HausDensity.hitTarget, minHeight: HausDensity.hitTarget, alignment: .trailing)
                        .contentShape(.rect)
                }
                .buttonStyle(.pressable)
                .disabled(!presentation.canAdd || isSaving)
                .opacity(presentation.canAdd ? 1 : 0.4)
                .accessibilityLabel("Add site restriction")
            }
        }
        .frame(minHeight: HausDensity.hitTarget)
        .padding(.leading, SettingsCardMetrics.leadingInset)
        .padding(.trailing, SettingsCardMetrics.trailingInset)
    }

    @ViewBuilder
    private var card: some View {
        switch presentation.body {
        case .blank:
            EmptyView()
        case .note(let text):
            AutomationNote(text)
        case .sites(let sites):
            ForEach(sites) { site in
                row(site)
                    .overlay(alignment: .bottom) {
                        if site.id != sites.last?.id { SettingsSeparator() }
                    }
            }
        }
    }

    @ViewBuilder
    private func row(_ site: BrowserSite) -> some View {
        let device = presentation.deviceName(for: site)
        let label = BrowserSiteRow(site: site, device: device, isMenu: canManage, loadIcon: browser.loadIcon)
        if canManage {
            Menu {
                BrowserDevicePicker(
                    title: "Device for \(site.domain)",
                    devices: devices ?? [],
                    selection: Binding(
                        get: { site.computerID },
                        set: { if let next = $0, next != site.computerID { change(site, to: next) } }
                    ),
                    missing: devices?.contains { $0.id == site.computerID } == true ? nil : (site.computerID, device)
                )
                Button("Remove restriction", role: .destructive) { removing = site }
            } label: {
                label
            }
            .menuStyle(.button)
            .buttonStyle(.pressableRow(cornerRadius: 0))
            .menuIndicator(.hidden)
            .disabled(isSaving)
            .accessibilityLabel([site.domain, device].compactMap { $0 }.joined(separator: ", "))
            .confirmationDialog(
                "Remove restriction for \(site.breakableDomain)?",
                isPresented: Binding(
                    get: { removing == site },
                    set: { if !$0 { removing = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button("Remove", role: .destructive) { change(site, to: nil) }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Agents will be able to open this site on other devices.")
            }
        } else {
            label.accessibilityElement(children: .combine)
        }
    }

    private func change(_ site: BrowserSite, to deviceID: String?) {
        guard !isSaving else { return }
        isSaving = true
        Task {
            defer { isSaving = false }
            do {
                try await browser.change(site, deviceID)
                sitesFailed = false
            } catch {
                failure = error.localizedDescription
                showsFailure = true
            }
        }
    }

    private func load() async {
        async let sites = failed(browser.reloadSites)
        async let devices = failed(browser.reloadDevices)
        let outcome = await (sites, devices)
        guard !Task.isCancelled else { return }
        (sitesFailed, devicesFailed) = outcome
    }

    private func failed(_ read: @MainActor () async throws -> Void) async -> Bool {
        do {
            try await read()
            return false
        } catch {
            return true
        }
    }
}

/// The devices a site can be restricted to, the current one checked. A device
/// that is gone stays listed, but cannot be chosen.
struct BrowserDevicePicker: View {
    let title: String
    let devices: [SettingsComputer]
    @Binding var selection: String?
    var missing: (id: String, name: String?)?

    var body: some View {
        Picker(title, selection: $selection) {
            if let missing, let name = missing.name {
                Text(name).tag(Optional(missing.id)).selectionDisabled()
            }
            ForEach(devices) { device in
                Text(device.name).tag(Optional(device.id))
            }
        }
        .pickerStyle(.inline)
    }
}

private struct BrowserSiteRow: View {
    let site: BrowserSite
    let device: String?
    let isMenu: Bool
    let loadIcon: @MainActor (BrowserSite) async -> Data?

    var body: some View {
        HStack(spacing: SettingsCardMetrics.iconGap) {
            BrowserSiteIconView(site: site, load: loadIcon)
                .frame(width: SettingsCardMetrics.iconSide)
            VStack(alignment: .leading, spacing: 2) {
                Text(site.breakableDomain)
                    .font(.body)
                    .foregroundStyle(HausPlatformColor.ink)
                if let device {
                    Text(device)
                        .font(.subheadline)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            if isMenu {
                SettingsChevron()
                    .padding(.leading, SettingsCardMetrics.valueGap - SettingsCardMetrics.iconGap)
            }
        }
        .padding(.vertical, 10)
        .frame(minHeight: SettingsCardMetrics.rowHeight)
        .padding(.leading, SettingsCardMetrics.leadingInset)
        .padding(.trailing, SettingsCardMetrics.trailingInset)
        .contentShape(.rect)
    }
}

private extension BrowserSite {
    /// Lets a long domain wrap after its dots rather than inside a word.
    var breakableDomain: String {
        domain.replacing(".", with: ".\u{200B}")
    }
}

#Preview("Browser") {
    NavigationStack {
        BrowserSettingsView(browser: .preview, devices: SettingsFixtures.computers, canManage: true)
    }
}

#Preview("Browser, accessibility size") {
    NavigationStack {
        BrowserSettingsView(browser: .preview, devices: SettingsFixtures.computers, canManage: true)
    }
    .dynamicTypeSize(.accessibility3)
}

#Preview("Browser, empty") {
    NavigationStack {
        BrowserSettingsView(browser: .fixture(sites: []), devices: SettingsFixtures.computers, canManage: true)
    }
}

#Preview("Browser, no device") {
    NavigationStack {
        BrowserSettingsView(browser: .fixture(sites: []), devices: [], canManage: true)
    }
}
