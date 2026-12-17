import AppKit

extension Proof {
    func checkFilterTags() throws {
        try open("Tags & filters", "Filters")
        let project = try find("Project is Haus")
        let status = try find("Status is Todo")
        let priority = try find("Priority is High")
        let remove = try find("Remove tag, Project is Haus")
        guard let tag = view.elements[project.id], tag.accessibilityRole() == .row,
            let group = tag.accessibilityParent() as? NSAccessibilityElement,
            group.accessibilityLabel() == "Issue filters",
            view.elements[remove.id]?.accessibilityLabel() == remove.title,
            !scene.items.contains(where: { $0.type == .text && $0.title == "Rework the sidebar" })
        else { throw GalleryError.failed("Named issue filters and their results") }

        try click(project)
        try key("@right")
        guard scene.focused?.id == status.id else { throw GalleryError.failed("Focus next tag") }
        try key("@tab")
        guard scene.focused?.isTag == false, scene.focused?.action != .flag else {
            throw GalleryError.failed("Tab must exit the tag group")
        }
        try key("@back")
        try key("@right")
        try key("@delete")
        guard scene.controls.filter(\.isTag).map(\.id) == [project.id, priority.id],
            scene.focused?.id == priority.id,
            scene.items.contains(where: { $0.type == .text && $0.title == "Rework the sidebar" })
        else { throw GalleryError.failed("Removing Status preserves the other filters and reveals more issues") }
        try key("@backspace")
        guard scene.focused?.id == project.id else { throw GalleryError.failed("Focus previous tag") }
        try press(remove.title)
        guard scene.tagGroup == nil, scene.focused?.title == "Filter" else {
            throw GalleryError.failed("Removing the last filter returns focus to Filter")
        }
        try choose(find("Filter"), status.title)
        try choose(find(status.title), "Remove tag, Status is Todo")
        guard scene.tagGroup == nil else { throw GalleryError.failed("Right-click removal") }

        try open("Tags & filters", "Tags")
        let web = try find("Remove tag, haus/web")
        guard let button = view.elements[web.id], button.accessibilityPerformPress(),
            scene.focused?.title == "haus/kit", !button.accessibilityPerformPress()
        else { throw GalleryError.failed("Accessibility removal targets one repository") }
        let kit = try find("Remove tag, haus/kit")
        try press("Enabled")
        guard let disabled = view.elements[kit.id], !disabled.isAccessibilityEnabled(),
            !disabled.accessibilityPerformPress(),
            scene.hit(CGPoint(x: kit.bounds.midX, y: kit.bounds.midY)) == nil
        else { throw GalleryError.failed("Disabled tag accepts input") }
        try press("Enabled")
        try press("Clear all")
        guard scene.tagGroup == nil else { throw GalleryError.failed("Clear repositories") }

        try open("Tags & filters", "Chips")
        try press("Design")
        try press("Bug")
        guard try find("Design").selected != 0, try find("Bug").selected != 0,
            try find("Docs").selected == 0 else { throw GalleryError.failed("Independent chip selection") }
    }
}
