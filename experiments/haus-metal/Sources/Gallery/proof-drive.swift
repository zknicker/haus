import AppKit

extension Proof {
    func checkDrive() throws {
        try open("Drive", "Folders")
        view.focus(try find("Collapse all"))
        try key("@tab")
        try key("@right")
        try key("@right")
        let image = try find("Cove.png")
        guard scene.focused?.id == image.id, image.selected != 0,
            view.elements[image.id]?.isAccessibilitySelected() == true
        else { throw GalleryError.failed("Tree arrows open the nested file") }
        try key("@left")
        try key("@left")
        let assets = try find("Assets")
        guard scene.focused?.title == "Assets", !scene.controls.contains(where: { $0.id == image.id }),
            let disclosure = view.elements[assets.id], disclosure.accessibilityRole() == .disclosureTriangle,
            !disclosure.isAccessibilityExpanded(), disclosure.accessibilityPerformPress(),
            disclosure.isAccessibilityExpanded(), try find("Cove.png").selected != 0
        else { throw GalleryError.failed("Collapsing and reopening Assets must keep Cove selected") }
        view.renderer.finishDisclosure()
        try press("Collapse all")
        try press("Expand all")
        try key("@tab")
        guard scene.focused?.id == image.id else { throw GalleryError.failed("Tree reentry restores selection") }
        try key("@down")
        guard scene.focused?.title == "Brief.md", try find("Cove.png").selected == 0 else {
            throw GalleryError.failed("Tree has one open file")
        }

        try open("File actions", "Selection")
        let move = "Move to…"
        guard !scene.controls.contains(where: { $0.title == move }) else {
            throw GalleryError.failed("Move requires a selection")
        }
        try press("Brief.md")
        try key("@down")
        try key("@space")
        try key("@down")
        try key("@tab")
        try key("@right")
        guard scene.focused?.title == "Clear selection" else { throw GalleryError.failed("Selection toolbar") }
        try key("@left")
        try key("@enter")
        guard scene.modal, let same = scene.accessibleItems.first(where: { $0.type == .disabled && $0.title == "Move here" }),
            view.elements[same.id]?.accessibilityPerformPress() == false
        else { throw GalleryError.failed("Cannot move into the current folder") }
        try press("Planning")
        try key("@escape")
        guard !scene.modal, scene.focused?.title == move,
            try find("Brief.md").selected != 0, try find("Cove.png").selected != 0
        else { throw GalleryError.failed("Cancel restores the selection and its toolbar") }
        try choose(find("Cove.png"), move)
        try press("Planning")
        guard try view.elements[find("Move here").id]?.accessibilityPerformPress() == true,
            scene.controls.filter({ $0.semanticRole == .check }).map(\.title) == ["Release notes.pdf"]
        else { throw GalleryError.failed("Only selected files leave Product") }
        try press("Planning")
        guard scene.controls.filter({ $0.semanticRole == .check }).map(\.title) == ["Brief.md", "Cove.png"]
        else { throw GalleryError.failed("Planning contains both moved files") }
        try press("Brief.md")
        try press(move)
        try press("Product")
        try press("Cancel")
        try key("@escape")
        guard try find("Brief.md").selected == 0, !scene.controls.contains(where: { $0.title == move })
        else { throw GalleryError.failed("Breadcrumb, Cancel and Clear selection") }
    }
}
