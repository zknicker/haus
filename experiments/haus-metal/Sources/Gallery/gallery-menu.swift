import AppKit

@MainActor final class GalleryMenu {
    let owner: Command
    private(set) var options: [Command]
    let filter: KitMenuSearch?
    let effort: KitEffortSlider?
    var empty: NSTextField?
    let generation: Int
    let surface: KitAnchoredMenu
    private var search = ""
    private var lastKey: TimeInterval = 0
    private var wheel: CGFloat = 0
    var accessibility: MenuAccessibility?

    init(owner: Command, options: [Command], scene: Scene) {
        self.owner = owner
        self.options = options
        self.generation = scene.generation
        let models = owner.value == Action.model.rawValue
        let projects = owner.value == Action.project.rawValue && options.contains { $0.action == .panel }
        if models {
            filter = KitMenuSearch(placeholder: "Search models", title: "Models")
            let levels = ["Low", "Medium", "High"] + (scene.state.model == 1 ? ["Extra high", "Max"] : [])
            effort = KitEffortSlider(levels: levels, selected: Int(scene.state.effort))
        } else {
            filter = projects ? KitMenuSearch(placeholder: "Search projects") : nil
            effort = nil
        }
        let selection = options.contains(where: \.menuSelected) && options.allSatisfy { $0.menuDecoration == nil }
        surface = KitAnchoredMenu(rows: Self.rows(options, icons: filter != nil),
            isSelection: filter != nil || selection, header: filter, footer: effort)
    }

    func replaceOptions(_ next: [Command]) {
        options = next
        accessibility = nil
        surface.replaceRows(Self.rows(next, icons: true))
    }

    func index(at point: CGPoint) -> Int? {
        surface.index(at: surface.convert(point, from: surface.superview))
    }

    func focus(_ index: Int?) {
        surface.focused = index
        if let index { surface.reveal(index) }
        accessibility?.update()
    }

    /// Pointer to keyboard handoff: the hovered enabled row becomes the focus, then hover is cleared.
    func takeHover() {
        if let hovered = surface.hovered, options.indices.contains(hovered), options[hovered].menuEnabled {
            focus(hovered)
        }
        surface.hovered = nil
        surface.showsFocus = true
    }

    func step(_ direction: Int) {
        takeHover()
        let indices = options.indices.filter { options[$0].menuEnabled }
        guard !indices.isEmpty else { return }
        let start = indices.firstIndex { $0 == surface.focused } ?? (direction > 0 ? -1 : 0)
        focus(indices[(start + direction + indices.count) % indices.count])
    }

    func match(_ text: String, timestamp: TimeInterval) {
        if timestamp - lastKey > 0.5 { search = "" }
        let repeats = search == text
        if !repeats { search += text }
        lastKey = timestamp
        let start = surface.focused.map { repeats || search.count == 1 ? $0 + 1 : $0 } ?? 0
        let order = Array(start..<options.count) + Array(0..<start)
        focus(
            order.first {
                options[$0].menuEnabled && options[$0].title.range(
                    of: search, options: [.anchored, .caseInsensitive, .diacriticInsensitive]) != nil
            } ?? surface.focused)
    }

    func scroll(_ event: NSEvent) {
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 30)
        let count = Int(wheel / 30)
        if count != 0 {
            wheel -= CGFloat(count * 30)
            surface.scroll(rows: count)
            accessibility?.update()
        }
    }
}

extension GalleryView {
    func openMenu(_ owner: Command, goingUp: Bool = false) {
        guard let choices = scene.menus[owner.id], !choices.isEmpty else { return }
        closeMenu(restoringFocus: false, animated: false)
        hideTooltip()
        scene.hover = nil
        focus(owner, presentsTooltip: false)
        let menu = GalleryMenu(owner: owner, options: choices, scene: scene)
        activeMenu = menu
        alignNativePickers()
        alignNativeToggles()
        menu.surface.showsFocus = scene.keyboardNavigation
        addSubview(menu.surface, positioned: .above, relativeTo: nil)
        placeMenu()
        menu.accessibility = MenuAccessibility(view: self, menu: menu)
        let available = choices.indices.filter { choices[$0].menuEnabled }
        let selected = menu.surface.isSelection ? available.first { choices[$0].menuSelected } : nil
        menu.focus(selected ?? (goingUp ? available.last : available.first))
        if menu.filter != nil { beginFiltering(menu) }
        updateAccessibility()
        KitOverlayMotion.enter(
            menu.surface, from: menu.surface.placementAnchor, scale: menu.surface.isSelection ? 0.95 : 0.9,
            verticalOffset: menu.surface.appearsBelow ? -4 : 4,
            animated: scene.motionEnabled)
    }

    func placeMenu() {
        guard let menu = activeMenu else { return }
        guard menu.generation == scene.generation,
            let owner = scene.controls.first(where: { $0.id == menu.owner.id })
        else {
            closeMenu(restoringFocus: false, animated: false)
            return
        }
        let selection = menu.surface.isSelection
        let models = menu.effort != nil
        let palette = Palette(scene)
        menu.filter?.style(palette)
        menu.effort?.style(palette)
        let width: CGFloat = selection ? max(192, owner.bounds.width) : 165
        menu.surface.place(
            anchor: owner.bounds, viewport: bounds, palette: palette,
            width: models ? 180 : width, trailing: !selection || models,
            preferAbove: models, listHeight: models ? 247.5 : nil)
        menu.placeEmptyLabel(palette)
        menu.accessibility?.update()
    }

    func closeMenu(restoringFocus: Bool = true, animated: Bool = true) {
        guard let menu = activeMenu else { return }
        activeMenu = nil
        alignNativePickers()
        alignNativeToggles()
        menu.surface.isClosing = true
        if menu.filter != nil { window?.makeFirstResponder(self) }
        KitOverlayMotion.exit(
            menu.surface, toward: menu.surface.placementAnchor,
            animated: animated && scene.motionEnabled)
        if restoringFocus {
            focus(
                scene.controls.first { $0.id == menu.owner.id && menu.generation == scene.generation },
                presentsTooltip: false)
        }
    }

    func commitMenu(_ index: Int) {
        guard let menu = activeMenu, menu.options.indices.contains(index),
            let owner = scene.controls.first(where: { $0.id == menu.owner.id }),
            menu.generation == scene.generation, menu.options[index].menuEnabled
        else { return }
        let item = menu.options[index]
        let panel = scene.state.panel
        closeMenu(restoringFocus: false)
        activate(item, from: owner)
        if scene.state.panel == panel {
            focus(scene.controls.first { $0.id == owner.id } ?? scene.focused, presentsTooltip: false)
        } else {
            updateAccessibility()
        }
    }

    /// The one Return/Space path, shared with the filter field.
    func commitMenuFocus(_ menu: GalleryMenu) {
        menu.takeHover()
        if let index = menu.surface.focused { commitMenu(index) }
    }

    func handleMenuKey(_ event: NSEvent) -> Bool {
        guard let menu = activeMenu else { return false }
        guard event.modifierFlags.intersection([.command, .control, .option]).isEmpty else { return false }
        switch event.keyCode {
        case 125: menu.step(1); return true
        case 126: menu.step(-1); return true
        case 36, 49, 76: commitMenuFocus(menu); return true
        default: break
        }
        menu.surface.showsFocus = true
        menu.surface.hovered = nil
        switch event.keyCode {
        case 53: closeMenu()
        case 48:
            closeMenu()
            moveFocus(backwards: event.modifierFlags.contains(.shift))
        case 115: menu.focus(menu.options.indices.first { menu.options[$0].menuEnabled })
        case 119: menu.focus(menu.options.indices.last { menu.options[$0].menuEnabled })
        default:
            if let key = event.characters, key.count == 1,
                key.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) })
            {
                menu.match(key, timestamp: event.timestamp)
            }
        }
        return true
    }
}
