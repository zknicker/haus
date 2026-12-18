import AppKit

/// Restore named examples through the usual actions, even if stories changed order.
struct GalleryPosition: Codable {
    let page: String
    let variant: String?
    let light, paused, textSize: Int32
    let frame: CGRect
    let minimized: Bool

    @MainActor init(_ scene: Scene, window: NSWindow) {
        page = String(describing: scene.story)
        variant = scene.items.first { $0.type == .target && $0.action == .variant && $0.selected != 0 }?.title
        light = scene.light
        paused = scene.state.paused
        textSize = scene.state.type_size
        frame = window.frame
        minimized = window.isMiniaturized
    }

    @MainActor func restore(_ scene: Scene, window: NSWindow) {
        let screen = NSScreen.screens.first { $0.frame.contains(CGPoint(x: frame.midX, y: frame.midY)) }
        window.setFrame(window.constrainFrameRect(frame, to: screen ?? window.screen), display: false)
        if scene.light != light { scene.send(.theme) }
        if scene.state.paused != paused { scene.send(.pause) }
        scene.send(.typeSize, textSize)
        if let example = scene.pages.first(where: {
            StoryID(rawValue: $0.value).map { String(describing: $0) } == page
        }) {
            scene.send(example)
            scene.reveal(example)
            if let option = scene.controls.first(where: { $0.action == .variant && $0.title == variant }) {
                scene.send(option)
            }
        }
    }
}

@MainActor func startPreview(_ scene: Scene, window: NSWindow, path: String) {
    let file = URL(fileURLWithPath: path)
    window.title = "Haus Gallery · Live"
    let reloading = FileManager.default.fileExists(atPath: path)
    if reloading {
        do {
            let saved = try JSONDecoder().decode(GalleryPosition.self, from: Data(contentsOf: file))
            saved.restore(scene, window: window)
            if saved.minimized { window.miniaturize(nil) }
        } catch {
            print("Couldn't restore Gallery position", error)
        }
    }
    if !reloading && !CommandLine.arguments.contains("--background") {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    } else if !window.isMiniaturized {
        window.orderBack(nil)
    }
    Task {
        do {
            for try await action in FileHandle.standardInput.bytes.lines {
                if action == "Reload" {
                    let position = GalleryPosition(scene, window: window)
                    do {
                        try JSONEncoder().encode(position).write(to: file, options: .atomic)
                    } catch {
                        print("Couldn't save Gallery position", error)
                    }
                    exit(75)
                }
                window.title = "Haus Gallery · " + action
            }
            window.title = "Haus Gallery · Preview stopped"
        } catch {
            window.title = "Haus Gallery · " + error.localizedDescription
            print("Gallery preview error", error)
        }
    }
}
