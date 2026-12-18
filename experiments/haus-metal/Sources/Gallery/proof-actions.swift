import AppKit

extension Proof {
    /// The Split button: a primary task target and a separate chevron that anchors a menu.
    func checkSplitButton() throws {
        try open("Buttons", "Split")
        let chevron = try find("More save options")
        let primary = try find("Save")
        guard chevron.id != primary.id, chevron.semanticRole == .popup, primary.semanticRole == .button else {
            throw GalleryError.failed("Split targets are not independent")
        }
        // The highlighted row of the open menu, or nil when it is closed.
        func row() -> String? {
            guard let menu = view.activeMenu, let i = menu.surface.focused, menu.options.indices.contains(i) else { return nil }
            return menu.options[i].title
        }
        func openMenu(_ keys: [String], opening: String) throws {
            view.focus(try find("More save options"))
            try key("@enter")
            guard row() == opening else { throw GalleryError.failed("Split menu opened on \(row() ?? "nothing")") }
            for name in keys { try key(name) }
        }

        try openMenu(["@down"], opening: "Save")
        guard row() == "Save and share" else { throw GalleryError.failed("Down did not reach the secondary choice") }
        try key("@down")
        guard row() == "Save" else { throw GalleryError.failed("Down stopped on the disabled item") }
        try key("@down")
        try key("@enter")
        guard view.activeMenu == nil, scene.state.selection == 1, scene.focused?.id == chevron.id else {
            throw GalleryError.failed("Secondary choice did not commit with focus on the chevron")
        }
        try openMenu([], opening: "Save and share")
        try key("@escape")
        guard view.activeMenu == nil, scene.focused?.id == chevron.id else {
            throw GalleryError.failed("Escape lost the chevron focus")
        }

        let task = try find("Save and share")
        func receipt() -> Bool { scene.items.contains { $0.type == .text && $0.title == "Shared" } }
        try click(task)
        guard scene.state.trigger == 1, receipt(), try find("Save and share").id == task.id else {
            throw GalleryError.failed("Primary click lost its identity or receipt")
        }
        view.focus(task)
        try key("@enter")
        try key("@enter")
        guard scene.state.trigger == 1, receipt(), scene.focused?.id == task.id else {
            throw GalleryError.failed("Keyboard primary activation lost focus or its receipt")
        }
        try openMenu(["@up", "@enter"], opening: "Save and share")
        try openMenu(["@down", "@enter"], opening: "Save")
        guard scene.state.selection == 1, scene.state.trigger == 0, !receipt() else {
            throw GalleryError.failed("Switching modes revived a stale receipt")
        }

        try press("Enabled")
        for title in ["More save options", "Save and share"] {
            let item = try disabledItem(title)
            guard let element = view.elements[item.id], !element.isAccessibilityEnabled(),
                !element.accessibilityPerformPress(),
                view.control(at: CGPoint(x: item.bounds.midX, y: item.bounds.midY)) == nil
            else { throw GalleryError.failed("Disabled Split \(title) stayed active") }
        }
        print("Verified Split targets, keyboard menu, focus return, receipt and disabled input")
    }

    /// `find` only sees enabled targets. A disabled one is a `.disabled` accessible item.
    private func disabledItem(_ title: String) throws -> Command {
        guard let item = scene.accessibleItems.first(where: { $0.type == .disabled && $0.title == title }) else {
            throw GalleryError.failed("Missing disabled item \(title)")
        }
        return item
    }
}
