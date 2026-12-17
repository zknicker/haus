import AppKit

@MainActor struct Proof {
    let view: GalleryView
    let destination: URL
    var scene: Scene { view.scene }
    init(_ view: GalleryView) {
        self.view = view
        destination = URL(
            fileURLWithPath: ProcessInfo.processInfo.environment["GALLERY_OUTPUT"] ?? ".build/proof")
    }
    func run() throws {
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        if CommandLine.arguments.contains("--review") {
            try review()
        } else if let index = CommandLine.arguments.firstIndex(of: "--drive") {
            try drive(Array(CommandLine.arguments.dropFirst(index + 1)))
        } else {
            try verify()
        }
        print("Evidence", destination.path)
    }

    func checkWindow(_ menu: NSMenu) throws {
        guard let window = view.window, let buttons = menu.item(withTitle: "Buttons"),
            let presence = menu.item(withTitle: "Presence")
        else { throw GalleryError.failed("Menu") }
        menu.performActionForItem(at: menu.index(of: buttons))
        try click(find("Continue"))
        _ = try find("Done")
        window.setContentSize(CGSize(width: 1080, height: 800))
        window.contentView?.layoutSubtreeIfNeeded()
        menu.performActionForItem(at: menu.index(of: presence))
        try click(find("Speaking"))
        guard scene.state.variant == 2, view.bounds.width == 1080, window.firstResponder === view else {
            throw GalleryError.failed("Window")
        }
        print("Offscreen menu, resize, first responder and pointer input passed")
    }

    func click(_ requested: Command, fraction: Double = 0.5, at hit: CGPoint? = nil) throws {
        var control = requested
        if control.action == .menu { throw GalleryError.failed("Choose a menu item with \(control.title)=>item") }
        if control.action == .open {
            scene.reveal(control)
            control = try find(control.title)
        }
        let rect = control.bounds
        let point = hit ?? CGPoint(x: rect.minX + rect.width * fraction, y: rect.midY)
        let location = view.convert(point, to: nil)
        guard view.control(at: point)?.id == control.id else {
            throw GalleryError.failed("Occluded \(control.title)")
        }
        if hit == nil && [.edit, .search, .date].contains(control.action) {
            view.focus(control)
            return
        }
        for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            guard
                let event = NSEvent.mouseEvent(
                    with: kind, location: location, modifierFlags: [], timestamp: 0, windowNumber: 0,
                    context: nil, eventNumber: 1, clickCount: 1, pressure: 1)
            else { throw GalleryError.failed("Input") }
            if kind == .leftMouseDown { view.mouseDown(with: event) } else { view.mouseUp(with: event) }
        }
        print("Click", control.title)
    }

    func exerciseControls(on tile: Command, failures: inout Set<String>) throws -> Int {
        var count = 0
        func checkResult() {
            do { try validateControls() } catch {
                failures.insert("\(scene.current.title) / \(tile.title) · \(error)")
            }
            count += 1
            scene.send(.reset)
            scene.send(tile)
        }
        let menus = scene.menus
        for target in scene.controls {
            switch target.action {
            case .open, .search, .pause, .theme, .reset, .choose, .variant, .date, .edit: continue
            case .menu where menus[target.id]?.first?.action == .typeSize: continue
            default: break
            }
            if target.action != .menu && target.semanticRole != .message {
                try click(target, fraction: target.adjustable ? 0.6 : 0.5)
                checkResult()
            }
            for item in menus[target.id] ?? [] {
                try choose(target, item.title)
                checkResult()
            }
        }
        return count
    }

    func save(_ name: String, crop: CGRect? = nil) throws {
        try autoreleasepool {
            let png = try view.renderer.snapshot(
                scene, time: 1.25,
                overlays: [view.finder, view.field, view.datePicker] + Array(view.readable.values), crop: crop)
            try png.write(to: destination.appendingPathComponent(name + ".png"))
        }
    }
}
