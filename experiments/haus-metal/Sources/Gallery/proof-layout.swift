import AppKit

extension Proof {
    func checkLayouts() throws {
        try checkWorkspaceLayout()
        try checkRouteErrorSurface()
        try checkMediaStrip()
    }

    private func checkWorkspaceLayout() throws {
        try open("Sidebar", "Workspace")
        let search = try find("Search"), create = try find("New")
        guard search.curve == 1, create.curve == 1, search.bounds.height == 30,
            create.bounds.width == 30, create.bounds.height == 30,
            create.bounds.minX - search.bounds.maxX == 7.5
        else { throw GalleryError.failed("Unexpected sidebar Search or New geometry") }
        try click(search)
        try insert("des", editor: view.field.editor)
        try key("@enter")
        guard !scene.modal, scene.focused?.id == search.id, try find("design").selected == 1
        else { throw GalleryError.failed("Opening a filtered project must return focus to Search") }
        try choose(create, "New task")
        try insert("Review the icon", editor: view.field.editor)
        try key("@enter")
        guard !scene.modal, scene.submitted == "Review the icon", scene.focused?.id == create.id
        else { throw GalleryError.failed("New task did not return to the sidebar") }
        let divider = try find("Resize sidebar")
        let toggle = try find("Toggle sidebar")
        guard let ax = view.elements[divider.id], ax.accessibilityRole() == .splitter,
            ax.accessibilityValue() as? Int == 240,
            ax.accessibilityMinValue() as? Int == 208, ax.accessibilityMaxValue() as? Int == 360
        else { throw GalleryError.failed("Sidebar divider exposes its role, width and resize range") }

        view.focus(divider)
        try key("@left")
        guard scene.focused?.id == divider.id, ax.accessibilityValue() as? Int == 224,
            ax.accessibilityPerformDecrement(), ax.accessibilityValue() as? Int == 208,
            !ax.accessibilityPerformDecrement()
        else { throw GalleryError.failed("Keyboard and accessibility share the bounded sidebar width") }
        try drag(try find("Resize sidebar"), to: CGPoint(x: divider.bounds.midX+220, y: divider.bounds.midY))
        guard ax.accessibilityValue() as? Int == 360, !ax.accessibilityPerformIncrement() else {
            throw GalleryError.failed("Pointer resize stops at the maximum sidebar width")
        }

        try press("product")
        let width = scene.items.first { $0.type == .text && $0.title == "Chat history" }?.bounds.width ?? 0
        view.focus(toggle)
        try key("@space")
        guard scene.focused?.id == toggle.id, scene.workspaceSidebar == nil,
            !scene.controls.contains(where: \.isSidebarSplitter),
            !scene.controls.contains(where: { $0.title == "product" }),
            scene.items.contains(where: { $0.type == .text && $0.title == "product" }),
            scene.items.first(where: { $0.type == .text && $0.title == "Chat history" })?.bounds.width ?? 0 > width
        else { throw GalleryError.failed("Collapse removes sidebar actions, expands content and keeps the selected chat") }
        try save("Workspace sidebar hidden")
        guard try axElement(find("Toggle sidebar"))?.accessibilityPerformPress() == true,
            scene.workspaceSidebar?.value == 360, try find("product").selected == 1
        else { throw GalleryError.failed("Reopening retains the previous width and selection") }
    }

    private func checkRouteErrorSurface() throws {
        try open("Empty & loading", "Page error")
        let details = try find("Technical Details")
        guard let ax = view.elements[details.id], ax.accessibilityRole() == .disclosureTriangle,
            !ax.isAccessibilityExpanded(), !scene.items.contains(where: { $0.type == .text && $0.title == "500 Request failed" })
        else { throw GalleryError.failed("Technical details start collapsed") }
        view.focus(details)
        try key("@enter")
        guard ax.isAccessibilityExpanded(), scene.focused?.id == details.id,
            let error = scene.items.first(where: { $0.type == .text && $0.title == "500 Request failed" }),
            let surface = scene.items.last(where: { $0.type == .fill && $0.bounds.contains(error.bounds) }),
            surface.ink == Theme.Ink.secondary.rawValue,
            !scene.controls.contains(where: { $0.bounds.minY >= surface.bounds.minY && surface.bounds.contains($0.bounds) })
        else { throw GalleryError.failed("Technical Details exposes a read-only secondary surface") }
        try save("Route error technical details")
        guard ax.accessibilityPerformPress(), !ax.isAccessibilityExpanded(),
            !scene.items.contains(where: { $0.type == .text && $0.title == "500 Request failed" })
        else { throw GalleryError.failed("Collapsing removes technical content from the tree") }
        try press("Try Again")
        try press("Technical Details")
        guard scene.items.contains(where: { $0.type == .text && $0.title == "503 Service unavailable" }) else {
            throw GalleryError.failed("Retry refreshes the route error")
        }
        try press("Back to Chats")
        guard scene.items.contains(where: { $0.type == .text && $0.title == "Chats" }),
            !scene.controls.contains(where: { $0.title == "Technical Details" })
        else { throw GalleryError.failed("Back to Chats leaves the error view") }
    }

    private func checkMediaStrip() throws {
        try open("Attachments", "Media strip")
        guard let start = scene.mediaStrip, start.selected == 2,
            view.mediaTiles(in: start).map(\.title) == ["Cove.png", "Timeline.png", "Launch brief.pdf"],
            view.mediaTiles(in: start).allSatisfy({ $0.bounds.size == CGSize(width: 176, height: 132) }),
            !scene.controls.contains(where: { $0.title == start.title })
        else { throw GalleryError.failed("The media strip starts with a trailing fade and no structural tab stop") }
        let area = try mediaStripAX()
        guard area.accessibilityCustomActions()?.map(\.name) == ["Scroll right"],
            area.accessibilityChildren()?.count == 3
        else { throw GalleryError.failed("The accessible scroll area owns only its visible tiles") }
        try save("Message attachments leading edge")
        view.focus(try find("Launch brief.pdf"))
        try key("@right")
        guard scene.mediaStrip?.selected == 3, scene.mediaStrip?.value == 1,
            scene.focused?.title == "Agenda.pdf"
        else { throw GalleryError.failed("Arrow navigation reveals and focuses the next offscreen tile") }
        try save("Message attachments middle")
        guard let strip = scene.mediaStrip,
            !view.scrollMedia(at: CGPoint(x: strip.bounds.minX-1, y: strip.bounds.midY), by: 1),
            let advance = try mediaStripAX().accessibilityCustomActions()?.first(where: { $0.name == "Scroll right" }),
            advance.handler?() == true, scene.mediaStrip?.value == 2
        else { throw GalleryError.failed("The strip scopes pointer scroll and exposes an accessibility scroll action") }
        guard view.scrollMedia(at: CGPoint(x: strip.bounds.midX, y: strip.bounds.midY), by: 1),
            scene.mediaStrip?.value == 3, scene.mediaStrip?.selected == 1,
            !view.scrollMedia(by: 1), try mediaStripAX().accessibilityCustomActions()?.map(\.name) == ["Scroll left"]
        else { throw GalleryError.failed("At the trailing edge only the leading fade and its action remain") }
        try save("Message attachments trailing edge")
        try press("Checklist.md")
        try key("@escape")
        guard scene.focused?.title == "Checklist.md", scene.mediaStrip?.value == 3 else {
            throw GalleryError.failed("Preview dismissal restores the chosen tile without resetting scroll")
        }
        try press("Show all media")
        guard let fitted = scene.mediaStrip, fitted.selected == 0,
            view.mediaTiles(in: fitted).count == 2, try mediaStripAX().accessibilityCustomActions()?.isEmpty != false
        else { throw GalleryError.failed("No fade or scroll action when all attachments fit") }
    }

    private func mediaStripAX() throws -> NSAccessibilityElement {
        guard let area = view.accessibilityChildren()?.compactMap({ $0 as? NSAccessibilityElement })
            .first(where: { $0.accessibilityRole() == .scrollArea && $0.accessibilityLabel() == "Message attachments" })
        else { throw GalleryError.failed("Missing accessible media strip") }
        return area
    }
}
