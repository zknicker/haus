import AppKit
import MetalKit

enum GalleryError: Error {
    case failed(String)
}

@MainActor final class Lifetime: NSObject, NSWindowDelegate {
    func windowDidChangeOcclusionState(_ notification: Notification) { surface.refresh() }
    func windowDidMove(_ notification: Notification) { surface.updateAccessibility() }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
}

let checkingWindow = CommandLine.arguments.contains("--window-check")
let proving = CommandLine.arguments.contains("--verify") || CommandLine.arguments.contains("--drive")
let app = NSApplication.shared
app.setActivationPolicy(proving || checkingWindow ? .accessory : .regular)
let scene = Scene()
let renderer = try Renderer()
let surface = GalleryView(scene, renderer)

let menu = NSMenu()
@MainActor func menuGroup(_ title: String) -> NSMenu {
    let group = NSMenu(title: title)
    menu.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = group
    return group
}
let applicationMenu = menuGroup("Haus Gallery")
applicationMenu.addItem(
    withTitle: "Quit Haus Gallery", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
let edit = menuGroup("Edit")
edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
edit.addItem(.separator())
edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

@MainActor final class Navigation: NSObject, NSMenuItemValidation {
    @objc func open(_ sender: NSMenuItem) { surface.selectPage(scene.pages[sender.tag]) }
    @objc func reset() { scene.send(.reset) }
    @objc func theme() { scene.send(.theme) }
    @objc func find() {
        surface.focus(scene.controls.first { $0.action == .search })
        surface.finder.editor.selectAll(nil)
    }
    func validateMenuItem(_ menuItem: NSMenuItem) -> Bool { !scene.modal }
}

let navigation = Navigation()
let pages = menuGroup("Gallery")
pages.addItem(withTitle: "Find Component…", action: #selector(Navigation.find), keyEquivalent: "k").target =
    navigation
pages.addItem(.separator())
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
window.contentMinSize = CGSize(width: 1080, height: 700)
window.contentView = surface
if proving || checkingWindow {
    window.makeFirstResponder(surface)
    surface.clipboard = NSPasteboard.withUniqueName()
    do {
        let proof = Proof(surface)
        if checkingWindow { try proof.checkWindow(pages) } else { try proof.run() }
        guard !window.isVisible && !app.isActive else { throw GalleryError.failed("Offscreen window") }
        surface.clipboard.releaseGlobally()
        exit(0)
    } catch {
        print(error)
        exit(1)
    }
}
window.center()
window.setFrameAutosaveName("HausGallery")
window.makeKeyAndOrderFront(nil)
window.makeFirstResponder(surface)
app.activate()
app.run()
