import AppKit
import CryptoKit
import HausKit
import NovaClient
import WebKit

// A window's two stacks have different owners. Never serialize live WebKit state or a send.
struct WorkspaceState: Codable {
    let tabs: Tabs.Snapshot
    let drafts: [String: String]
    let frame: CGRect
    let sidebarHidden: Bool
    let divider: Float
    let swapped: Bool
    let webFocused: Bool
    let urls: [URL]
    let selectedPage: Int

    @MainActor init(_ surface: Surface) {
        let scene = surface.scene
        tabs = scene.tabs.snapshot
        drafts = surface.client.unsentText
        frame = surface.window?.frame ?? surface.bounds
        sidebarHidden = scene.sidebarHidden
        divider = scene.divider
        swapped = scene.panesSwapped
        webFocused = scene.webFocused
        var saved = [URL]()
        var index = 0
        for page in scene.browser.pages {
            guard let url = page.url ?? page.requestedURL, url.user == nil, url.password == nil,
                url.isWebLink else { continue }
            if page === scene.browser.current { index = saved.count }
            saved.append(url)
        }
        urls = saved
        selectedPage = index
    }

    @MainActor func restore(_ surface: Surface) {
        let scene = surface.scene
        if let window = surface.window, frame.width >= 720, frame.height >= 500,
            NSScreen.screens.contains(where: { $0.visibleFrame.intersects(frame) }) {
            window.setFrame(window.constrainFrameRect(frame, to: nil), display: false)
        }
        scene.sidebarHidden = sidebarHidden
        scene.divider = divider
        scene.panesSwapped = swapped
        surface.client.restoreTabs(tabs, drafts: drafts)
        for url in urls { scene.browser.open(url) }
        scene.browser.select(selectedPage)
        if webFocused && scene.browser.current != nil { surface.focusPage() }
        else { surface.focusComposer() }
    }
}

extension Lifetime {
    func workspaceURL(for client: Conversation) throws -> URL? {
        guard let server = client.server?.id, let viewer = client.viewerID else { return nil }
        if parity {
            guard ["windows", "relaunch", "panes", "restore-panes", "live-task", "live-return"].contains(CommandLine.arguments[2]) else { return nil }
            return URL(fileURLWithPath: CommandLine.arguments[6]).appending(path: "workspace.json")
        }
        let scope = try JSONEncoder().encode([String(port), server, viewer])
        let name = SHA256.hash(data: scope).map { String(format: "%02x", $0) }.joined()
        let folder = URL.applicationSupportDirectory.appending(path: "Haus Nova/Workspaces")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
            attributes: [.posixPermissions: 0o700])
        return folder.appending(path: name + ".json")
    }

    func restoreWorkspace(_ first: Surface) throws {
        guard let url = try workspaceURL(for: first.client),
            FileManager.default.fileExists(atPath: url.path) else { return }
        let states = try JSONDecoder().decode([WorkspaceState].self, from: Data(contentsOf: url))
        states.first?.restore(first)
        for state in states.dropFirst() {
            try openWindow { surface in
                guard try self.workspaceURL(for: surface.client) == url else { return }
                state.restore(surface)
            }
        }
    }

    func saveWorkspace() throws {
        guard let first = surfaces.first, let url = try workspaceURL(for: first.client) else { return }
        var states = [WorkspaceState]()
        for surface in surfaces {
            guard surface.client.workspaceReady == nil,
                try workspaceURL(for: surface.client) == url else { return }
            states.append(WorkspaceState(surface))
        }
        try JSONEncoder().encode(states).write(to: url, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }
}
