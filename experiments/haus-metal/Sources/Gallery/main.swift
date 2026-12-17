import AppKit
import MetalKit

enum GalleryError: Error {
    case noGPU
    case failed(String)
}

@MainActor final class Lifetime: NSObject, NSWindowDelegate {
    func windowDidChangeOcclusionState(_ notification: Notification) { surface.refresh() }
    func windowDidMove(_ notification: Notification) { surface.updateAccessibility() }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
}

let app = NSApplication.shared
let scene = Scene()
let renderer = try Renderer()
let surface = GalleryView(scene, renderer)
if CommandLine.arguments.contains("--verify") || CommandLine.arguments.contains("--drive") {
    do {
        try Proof(surface).run()
        exit(0)
    } catch {
        print(error)
        exit(1)
    }
}
app.setActivationPolicy(.regular)
let menu = NSMenu()
@MainActor func menuGroup(_ title: String) -> NSMenu {
    let group = NSMenu(title: title)
    menu.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = group
    return group
}
let applicationMenu = menuGroup("Haus Gallery")
applicationMenu.addItem(
    withTitle: "Quit Haus Gallery", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

@MainActor final class Navigation: NSObject {
    @objc func open(_ sender: NSMenuItem) { scene.send(scene.pages[sender.tag]) }
    @objc func reset() { scene.send(.reset) }
    @objc func theme() { scene.send(.theme) }
}
let navigation = Navigation()
let pages = menuGroup("Gallery")
for (index, page) in scene.pages.enumerated() {
    let item = pages.addItem(
        withTitle: page.title, action: #selector(Navigation.open(_:)),
        keyEquivalent: index < 10 ? String((index + 1) % 10) : "")
    item.target = navigation
    item.tag = index
}
pages.addItem(.separator())
pages.addItem(withTitle: "Reset controls", action: #selector(Navigation.reset), keyEquivalent: "r").target =
    navigation
pages.addItem(withTitle: "Change theme", action: #selector(Navigation.theme), keyEquivalent: "d").target =
    navigation
app.mainMenu = menu
let window = NSWindow(
    contentRect: surface.bounds, styleMask: [.titled, .closable, .miniaturizable, .resizable],
    backing: .buffered, defer: false)
let lifetime = Lifetime()
window.delegate = lifetime
window.title = "Haus Gallery"
window.contentMinSize = CGSize(width: 1080, height: max(800, 312 + scene.pages.count * 34))
window.contentView = surface
let checkingWindow = CommandLine.arguments.contains("--window-check")
if !checkingWindow { window.setFrameAutosaveName("HausGallery") }
window.center()
window.makeKeyAndOrderFront(nil)
window.makeFirstResponder(surface)
if checkingWindow {
    Task {
        do {
            try await Task.sleep(for: .milliseconds(300))
            guard let buttons = pages.item(withTitle: "Buttons"),
                let presence = pages.item(withTitle: "Presence")
            else { throw GalleryError.failed("Menu") }
            pages.performActionForItem(at: pages.index(of: buttons))
            let proof = Proof(surface)
            try proof.click(proof.find("Continue"))
            _ = try proof.find("Done")
            window.setContentSize(CGSize(width: 1080, height: 800))
            pages.performActionForItem(at: pages.index(of: presence))
            try await Task.sleep(for: .milliseconds(250))
            try proof.click(proof.find("Speaking"))
            guard scene.state.variant == 2, scene.size.width == 1080, window.firstResponder === surface,
                surface.successfulDraws > 0
            else { throw GalleryError.failed("Window") }
            print("Menu, resize, focus, input and drawable submission passed")
            exit(0)
        } catch {
            print(error)
            exit(1)
        }
    }
} else {
    app.activate()
}
app.run()
