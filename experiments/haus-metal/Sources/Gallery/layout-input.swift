import AppKit

extension Scene {
    var mediaStrip: Command? {
        guard !modal else { return nil }
        return items.last { $0.type == .scrollShadow }
    }

    var workspaceSidebar: Command? {
        accessibleItems.first { $0.type == .readout && $0.title == "Workspace sidebar" }
    }
}

extension Command {
    var isSidebarSplitter: Bool { action == .split && title == "Resize sidebar" }
    var isPaneSplitter: Bool { action == .split && semanticRole == .splitter && !isSidebarSplitter }
    var isMediaTile: Bool { type == .target && action == .panel }
}

extension GalleryView {
    override func resetCursorRects() {
        super.resetCursorRects()
        for item in scene.controls {
            if item.isSidebarSplitter { addCursorRect(item.bounds, cursor: .resizeLeftRight) }
            if item.semanticRole == .movable { addCursorRect(item.bounds, cursor: .openHand) }
        }
    }

    func alignPaneSplitter(replacing: Bool) {
        let layout = scene.modal ? nil : KitPaneSplitter.layout(in: scene.items)
        if replacing || layout == nil {
            if window?.firstResponder === paneSplitter { window?.makeFirstResponder(self) }
            paneSplitter?.conceal()
            paneSplitter?.removeFromSuperview()
            paneSplitter = nil
        }
        guard let layout else { return }
        if paneSplitter == nil {
            let splitter = KitPaneSplitter()
            let id = layout.target.id
            splitter.identifier = NSUserInterfaceItemIdentifier("pane-divider")
            splitter.isUncovered = { [weak self] in
                guard let self else { return false }
                return activeMenu == nil
            }
            splitter.onResize = { [weak self] position, viaKeyboard in
                guard let self else { return }
                if viaKeyboard { scene.keyboardNavigation = true }
                scene.send(.split, Int32(position.rounded()))
            }
            splitter.onFocusChange = { [weak self] focus in
                guard let self else { return }
                let previousRing = scene.focusRing
                if focus == .unfocused {
                    if scene.focus == id { scene.focus = nil }
                } else {
                    scene.keyboardNavigation = focus == .keyboard
                    scene.focus = id
                }
                if previousRing != scene.focusRing, window?.isVisible == true { draw() }
            }
            splitter.onTab = { [weak self] backwards in self?.moveFocus(backwards: backwards) }
            addSubview(splitter)
            paneSplitter = splitter
        }
        paneSplitter?.update(target: layout.target, range: layout.range)
    }

    func handleLayoutKey(_ event: NSEvent) -> Bool {
        guard event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty,
            let focused = scene.focused
        else { return false }
        if focused.isSidebarSplitter && [123, 124, 115, 119].contains(event.keyCode) {
            let delta: Int32
            switch event.keyCode {
            case 115: delta = -360
            case 119: delta = 360
            case 123: delta = -16
            default: delta = 16
            }
            _ = resizeSidebar(focused, by: delta)
            return true
        }
        guard let strip = scene.mediaStrip, focused.isMediaTile, strip.bounds.contains(focused.bounds),
            [123, 124].contains(event.keyCode)
        else { return false }
        let step: Int32 = event.keyCode == 123 ? -1 : 1
        let next = focused.value + step
        if mediaTiles(in: strip).contains(where: { $0.value == next }) == false {
            _ = scrollMedia(by: step)
        }
        if let strip = scene.mediaStrip, let tile = mediaTiles(in: strip).first(where: { $0.value == next }) {
            focus(tile)
        }
        return true
    }

    func resizeSidebar(_ control: Command, by delta: Int32) -> Bool {
        guard let sidebar = scene.workspaceSidebar else { return false }
        let width = min(360, max(208, sidebar.value + delta))
        guard width != sidebar.value else { return false }
        scene.send(.split, control.value + width - sidebar.value)
        return true
    }

    func mediaTiles(in strip: Command) -> [Command] {
        scene.controls.filter { $0.isMediaTile && strip.bounds.contains($0.bounds) }
    }

    @discardableResult func scrollMedia(at point: CGPoint? = nil, by step: Int32) -> Bool {
        guard let strip = scene.mediaStrip, point.map(strip.bounds.contains) ?? true else { return false }
        let offset = min(strip.option, max(0, strip.value + step))
        guard offset != strip.value else { return false }
        let oldFocus = scene.focused.flatMap {
            $0.isMediaTile && strip.bounds.contains($0.bounds) ? $0 : nil
        }
        scene.send(.order, offset)
        if oldFocus != nil, scene.focused == nil, let updated = scene.mediaStrip {
            let tiles = mediaTiles(in: updated)
            if let nearest = step > 0 ? tiles.first : tiles.last { focus(nearest) }
        }
        return true
    }

    func mediaAccessibility(_ strip: Command, in window: NSWindow) -> NSAccessibilityElement {
        let generation = scene.generation
        let element = NSAccessibilityElement()
        element.setAccessibilityRole(.scrollArea)
        element.setAccessibilityLabel(strip.title)
        element.setAccessibilityParent(self)
        element.setAccessibilityFrame(window.convertToScreen(convert(strip.bounds, to: nil)))
        let steps: [(name: String, step: Int32, flag: Int32)] = [("Scroll left", -1, 1), ("Scroll right", 1, 2)]
        element.setAccessibilityCustomActions(steps.filter { strip.selected & $0.flag != 0 }.map { action in
            NSAccessibilityCustomAction(name: action.name) { [weak self] in
                MainActor.assumeIsolated {
                    guard let self, self.scene.generation == generation else { return false }
                    return self.scrollMedia(by: action.step)
                }
            }
        })
        return element
    }
}
