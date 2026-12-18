import AppKit
import HausKit
import NovaClient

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
let lifetime = Lifetime()
app.delegate = lifetime
@MainActor func launch() throws {
    let surface = try lifetime.openWindow { try lifetime.restoreWorkspace($0) }
    if !background { app.activate() }
    guard parity else { return }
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
try launch()
app.run()
