import AppKit

extension Command {
    var isTag: Bool { semanticRole == .gridCell && action == .none }
}

extension Scene {
    var tagGroup: (label: String, bounds: CGRect)? {
        guard current.title == "Tags & filters" else { return nil }
        var bounds = CGRect.null
        for item in accessibleItems where item.type == .target || item.type == .disabled {
            if item.isTag || (item.action == .flag && item.bounds.intersects(bounds)) {
                bounds = bounds.union(item.bounds)
            }
        }
        guard !bounds.isNull else { return nil }
        return (state.variant == 0 ? "Selected repositories" : "Issue filters", bounds)
    }

    // The tag and its close button share a key. Only the tag participates in Tab navigation.
    func tagOwner(of item: Command) -> Command? {
        guard item.action == .flag else { return nil }
        return controls.first { $0.isTag && menus[$0.id]?.first?.id == item.id }
    }
}

extension GalleryView {
    func handleTagAction(_ item: Command, from origin: Command?) -> Bool {
        if item.isTag {
            focus(item)
            return true
        }
        guard item.action == .flag, origin?.action != .menu,
            let picker = scene.controls.first(where: { $0.action == .menu && $0.value == Action.flag.rawValue })
        else { return false }
        let tags = scene.controls.filter(\.isTag)
        guard let index = tags.firstIndex(where: { $0.value == item.value }) else {
            scene.send(item)
            focus(picker)
            announce("All tags removed")
            return true
        }
        scene.send(item)
        let remaining = scene.controls.filter(\.isTag)
        focus(remaining.indices.contains(index) ? remaining[index] : remaining.last ?? picker)
        announce("Removed \(tags[index].title)")
        return true
    }

    func handleTagKey(_ event: NSEvent) -> Bool {
        guard [51, 117].contains(event.keyCode),
            event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty,
            let item = scene.focused, item.isTag, let remove = scene.menus[item.id]?.first
        else { return false }
        activate(remove, from: item)
        return true
    }
}
