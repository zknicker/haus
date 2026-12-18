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
        guard let shell = layers.item(withTitle: "App shell")?.submenu, let workspace = shell.item(withTitle: "App shell") else {
            throw GalleryError.failed("Missing shell in the Layers menu")
        }
        shell.performActionForItem(at: shell.index(of: workspace))
        guard scene.story == .story20_shell else { throw GalleryError.failed("Layers opened the wrong example") }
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
        scene.send(.theme)
        scene.send(.typeSize, 1)
        scene.send(.pause)
        let saved = GalleryPosition(scene, window: window)
        menu.performActionForItem(at: menu.index(of: buttons))
        scene.send(.theme)
        scene.send(.typeSize, 0)
        scene.send(.pause)
        window.setContentSize(.init(width: 1180, height: 742))
        let bytes = try JSONEncoder().encode(saved)
        try JSONDecoder().decode(GalleryPosition.self, from: bytes).restore(scene, window: window)
        guard scene.current.title == "Presence", scene.state.variant == 2, scene.light == saved.light,
            scene.state.type_size == 1, scene.state.paused == saved.paused, window.frame.size == saved.frame.size
        else { throw GalleryError.failed("Lost Gallery position on reload") }
        try open("Dialogs & sheets", "Sheet")
        try press("Preferences")
        let obscured = GalleryPosition(scene, window: window)
        try key("@escape")
        try open("Home composer")
        try press("Model")
        guard let picker = view.activeMenu, let filter = picker.filter,
            let search = menu.item(withTitle: "Find Component…")
        else { throw GalleryError.failed("Picker and Find Component") }
        let point = filter.field.convert(CGPoint(x: 48, y: 12), to: view)
        guard picker.surface.hitTest(point) != nil else { throw GalleryError.failed("Blocked model filter") }
        menu.performActionForItem(at: menu.index(of: search))
        guard view.activeMenu == nil, window.firstResponder === view.finder.editor,
            picker.surface.hitTest(point) == nil
        else { throw GalleryError.failed("Find left a picker handling input") }
        obscured.restore(scene, window: window)
        guard scene.current.title == "Dialogs & sheets", scene.state.variant == 2, !scene.modal else {
            throw GalleryError.failed("Reload lost the example behind a sheet")
        }
        print("Offscreen menu, resize, first responder, pointer and preview restoration passed")
    }

    func click(_ requested: Command, fraction: Double = 0.5, at hit: CGPoint? = nil) throws {
        var control = requested
        if control.action == .open {
            scene.reveal(control)
            control = try find(control.title)
        }
        let rect = control.bounds
        let point = hit ?? CGPoint(x: rect.minX + rect.width * fraction, y: rect.midY)
        guard view.control(at: point)?.id == control.id else {
            throw GalleryError.failed("Occluded \(control.title)")
        }
        if control.isNativeToggle {
            // AppKit's button tracking owns the click, so deliver it to the view under the pointer.
            try crossing(nativeToggle(control), entered: true)
            try clickNative(control, at: point)
            return
        }
        if control.action == .nativePicker {
            // The window is offscreen. Confirm ownership without entering AppKit's menu tracking loop.
            guard let picker = view.nativePickers[control.id],
                view.hitTest(view.convert(point, to: view.superview)) === picker
            else {
                throw GalleryError.failed("Did not hit the native \(control.title) picker")
            }
            view.focus(control)
            return
        }
        if hit == nil && [.edit, .search, .date].contains(control.action),
            let target = view.hitTest(view.convert(point, to: view.superview)), target !== view
        {
            // Validate the native destination before focusing. Sending mouseDown to
            // TextKit would wait for a real mouse-up in its tracking loop.
            let owner: NSView = control.action == .date ? view.datePicker :
                (control.action == .search ? view.finder.editor : view.editor(for: control))
            guard target === owner || target.isDescendant(of: owner) else {
                throw GalleryError.failed("Wrong editor under \(control.title): \(type(of: target)) at \(point), owner \(owner.frame), visible \(owner.visibleRect), field \(view.field.frame), clip \(view.field.contentView.bounds)")
            }
            view.focus(control)
            return
        }
        try pointerClick(at: point)
        print("Click", control.title)
    }

    func pointerClick(at point: CGPoint) throws {
        let location = view.convert(point, to: nil)
        let hit = view.hitTest(view.convert(point, to: view.superview))
        guard let window = view.window, let target = hit, target === view || target === view.paneSplitter else {
            throw GalleryError.failed("Pointer missed the canvas on \(scene.current.title) at \(point): \(String(describing: hit))")
        }
        for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            guard
                let event = NSEvent.mouseEvent(
                    with: kind, location: location, modifierFlags: [], timestamp: 0,
                    windowNumber: window.windowNumber,
                    context: nil, eventNumber: 1, clickCount: 1, pressure: 1)
            else { throw GalleryError.failed("Input") }
            if kind == .leftMouseDown { target.mouseDown(with: event) } else { target.mouseUp(with: event) }
        }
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
            if ![.menu, .nativePicker].contains(target.action) && target.semanticRole != .message {
                try click(target, fraction: target.adjustable ? 0.6 : 0.5)
                checkResult()
            }
            for item in menus[target.id] ?? [] where item.menuEnabled {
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
                overlays: [view.finder, view.field, view.formNote, view.datePicker] + Array(view.readable.values)
                    + [view.copyButton.superview == nil ? nil : view.copyButton, view.liveConversation, view.liveConversation?.actions, view.activeMenu?.surface, view.tooltip.surface, view.browserAddress.surface]
                    .compactMap { $0 }, crop: crop)
            try png.write(to: destination.appendingPathComponent(name + ".png"))
        }
    }
}
