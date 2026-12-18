import AppKit
import HausKit
import NovaClient

@MainActor final class Lifetime: NSObject, NSApplicationDelegate, NSWindowDelegate {
    func applicationDidBecomeActive(_ notification: Notification) {
        surface.viewportChanged()
        surface.client.sidebar.refresh()
    }
    func applicationDidResignActive(_ notification: Notification) { surface.viewportChanged() }
    func windowDidUpdate(_ notification: Notification) {
        surface.trackPaneFocus()
        if let lifted = client.sidebar.lifted, lifted != surface.focusedSidebarChat {
            client.sidebar.drop(save: false)
        }
    }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
    func windowDidBecomeKey(_ notification: Notification) { surface.viewportChanged() }
    func windowDidResignKey(_ notification: Notification) {
        surface.actions.close()
        surface.mentions.close()
        surface.viewportChanged()
    }
    func windowDidChangeOcclusionState(_ notification: Notification) {
        surface.updateMotion()
        if surface.window?.occlusionState.contains(.visible) == true { surface.draw() }
        surface.viewportChanged()
    }
}

let app = NSApplication.shared
let parity = CommandLine.arguments.contains("--parity")
let port = try parity ? Parity.port() : UInt16(Bundle.main.infoDictionary!["HausServerPort"] as! Int)
let background = parity && !Parity.foreground
let accessory = Bundle.main.object(forInfoDictionaryKey: "LSUIElement") as? Bool == true
guard background == accessory else {
    FileHandle.standardError.write(Data("Offscreen comparisons require the background app bundle.\n".utf8))
    exit(1)
}
if background {
    guard app.activationPolicy() == .accessory || app.setActivationPolicy(.accessory) else {
        FileHandle.standardError.write(Data("Could not keep Nova in background mode.\n".utf8))
        exit(1)
    }
    for name in [NSApplication.didBecomeActiveNotification, NSWindow.didBecomeKeyNotification] {
        _ = NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
            FileHandle.standardError.write(Data("A comparison took desktop focus.\n".utf8))
            exit(1)
        }
    }
} else {
    app.setActivationPolicy(.regular)
}
let client = Conversation(port: port, preferences: parity ? Parity.preferences : .standard)
let surface = try Surface(Scene(client), Renderer())
let menu = NSMenu()
@MainActor func group(_ name: String) -> NSMenu {
    let items = NSMenu(title: name)
    menu.addItem(withTitle: name, action: nil, keyEquivalent: "").submenu = items
    return items
}
group("Haus Nova").addItem(
    withTitle: "Quit Haus Nova", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
let edit = group("Edit")
for (title, key, action) in [
    ("Undo", "z", "undo:"), ("Redo", "Z", "redo:"), ("Cut", "x", "cut:"),
    ("Copy", "c", "copy:"), ("Paste", "v", "paste:"), ("Select All", "a", "selectAll:"),
] {
    edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
}
group("View").addItem(
    withTitle: "Reload", action: #selector(Surface.reload), keyEquivalent: "r"
).target = surface
surface.installNavigation(go: group("Go"), tab: group("Tab"))
app.mainMenu = menu
let window = NSWindow(
    contentRect: surface.bounds, styleMask: [.titled, .closable, .miniaturizable, .resizable],
    backing: .buffered, defer: false)
let lifetime = Lifetime()
app.delegate = lifetime
window.delegate = lifetime
window.title = "Haus Nova"
window.contentMinSize = CGSize(width: 720, height: 500)
window.contentView = surface
window.center()
if parity {
    window.appearance = NSAppearance(named: Parity.sending ? .darkAqua : .aqua)
} else {
    window.setFrameAutosaveName("HausNova")
}
if !background {
    window.makeKeyAndOrderFront(nil)
    app.activate()
}
Task { await client.start() }
if parity {
    Task {
        do {
            try await Parity.run(surface)
            if background && (NSApp.isActive || NSApp.windows.contains(where: \.isVisible)) {
                throw Parity.Failure(reason: "A hidden comparison reached the desktop")
            }
            exit(0)
        } catch {
            FileHandle.standardError.write(Data("Nova comparison failed. \(error)\n".utf8))
            exit(1)
        }
    }
}
app.run()
