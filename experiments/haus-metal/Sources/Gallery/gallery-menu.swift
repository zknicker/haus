import AppKit

/// Resolve filtered rows against the immutable commands from this menu opening.
@MainActor final class GalleryMenu {
    let owner: Command
    let generation: Int
    let list: KitSearchList
    private let commands: [Command]
    var surface: KitAnchoredMenu { list.surface }
    var filter: KitMenuSearch? { list.search }
    var effort: KitEffortSlider? { list.effort }
    var empty: NSTextField? { list.empty }
    var accessibility: KitSearchListAccessibility? { list.accessibility }
    var options: [Command] { list.items.map { commands[$0.sourceIndex] } }

    init(owner: Command, options: [Command], scene: Scene) {
        self.owner = owner
        self.generation = scene.generation
        commands = options
        let workspace = owner.isWorkspaceSearch
        let models = owner.value == Action.model.rawValue
        let projects = owner.value == Action.project.rawValue && options.contains { $0.action == .panel }
        let items = options.enumerated().map { Self.item($1, id: $0, icons: models || projects) }
        if models {
            let levels = ["Low", "Medium", "High"] + (scene.state.model == 1 ? ["Extra high", "Max"] : [])
            list = .models(title: owner.title, items: items, levels: levels, selected: Int(scene.state.effort))
        } else {
            let selection = options.contains(where: \.menuSelected) && options.allSatisfy { $0.menuDecoration == nil }
            let noun = workspace ? "destinations" : "projects"
            let search = projects || workspace ? KitMenuSearch(placeholder: "Search " + noun) : nil
            list = KitSearchList(title: owner.title, items: items, isSelection: projects || selection,
                search: search, noun: noun)
        }
    }

    private static func item(_ option: Command, id: Int, icons: Bool) -> KitSearchList.Item {
        let icon: String? = switch option.action {
        case .model: option.value == 2 ? "sun.max" : "rosette"
        case .project: "number"
        case .panel: "plus"
        default: nil
        }
        let kind: KitSearchList.Item.Kind = switch option.menuDecoration {
        case .header: .heading
        case .separator: .divider
        case nil: .option
        }
        let key = option.menuDecoration == nil ? option.id : "decoration/\(id)"
        return .init(id: key, title: option.title, kind: kind, selected: option.menuSelected,
                     enabled: option.menuEnabled, icon: icons ? icon : nil, pinned: option.action == .panel)
    }
}

extension Command {
    var isWorkspaceSearch: Bool { action == .menu && value == Action.openTab.rawValue }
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
        bindMenu(menu)
        alignNativePickers()
        alignNativeToggles()
        menu.surface.showsFocus = scene.keyboardNavigation
        addSubview(menu.surface, positioned: .above, relativeTo: nil)
        placeMenu()
        menu.list.start(fromEnd: goingUp, animated: scene.motionEnabled)
        updateAccessibility()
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
        menu.list.place(
            anchor: owner.bounds, viewport: bounds, palette: Palette(scene),
            width: models ? 180 : selection ? max(192, owner.bounds.width) : 165,
            trailing: !selection || models, preferAbove: models, listHeight: models ? 247.5 : nil)
    }

    func closeMenu(restoringFocus: Bool = true, animated: Bool = true) {
        guard let menu = activeMenu else { return }
        activeMenu = nil
        alignNativePickers()
        alignNativeToggles()
        menu.list.close(restoring: self, animated: animated && scene.motionEnabled)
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
        if scene.state.panel == panel && item.action != .openTab {
            focus(scene.controls.first { $0.id == owner.id } ?? scene.focused, presentsTooltip: false)
        } else {
            updateAccessibility()
        }
    }

    func handleMenuKey(_ event: NSEvent) -> Bool { activeMenu?.list.handleKey(event) ?? false }
}
