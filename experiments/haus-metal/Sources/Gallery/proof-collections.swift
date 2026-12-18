import AppKit

extension Proof {
    func checkCollections() throws {
        try open("Cards", "Project")
        try choose(find("Card menu"), "Pin")
        guard !scene.modal, scene.items.contains(where: { $0.type == .symbol && $0.title == "pin.fill" })
        else { throw GalleryError.failed("Pin must not open the card") }
        try press("Product design")
        try key("@escape")
        guard scene.focused?.title == "Product design" else { throw GalleryError.failed("Card focus return") }

        try open("Cards", "Item group")
        try press("Release notes")
        try key("@down")
        try key("@right")
        let actions = try find("Issue list actions")
        guard scene.focused?.id == actions.id, view.elements[actions.id]?.accessibilityPerformPress() == true
        else { throw GalleryError.failed("Reach trailing actions from the row") }
        try key("@enter")
        guard scene.modal, scene.items.contains(where: { $0.type == .modal && $0.title == "Issue list" })
        else { throw GalleryError.failed("Preview from the trailing menu") }
        try key("@escape")
        guard scene.focused?.id == actions.id, try find("Release notes").selected != 0
        else { throw GalleryError.failed("Preview changed selection or lost its trigger") }
        try choose(find("Beta brief"), "Copy name")
        guard view.clipboard.string(forType: .string) == "Beta brief", try find("Release notes").selected != 0
        else { throw GalleryError.failed("Context action must address its own file") }
        try checkPortraits()
        try checkDocumentGrid()
        try checkChatSearch()
    }

    private func checkChatSearch() throws {
        let label = GalleryChatSearch.field
        let editor = view.field.editor
        let rows = { scene.controls.filter { $0.semanticRole == .row && $0.action == .panel }.map(\.title) }
        let shows = { (text: String) in scene.items.contains { $0.type == .text && $0.title == text } }
        let has = { (title: String) in scene.controls.contains { $0.title == title } }
        func query(_ text: String) throws {
            try click(find(label))
            try insert(text, editor: editor)
        }

        try open("Chat search")
        guard shows("Search this Server"), rows().isEmpty, !has("Clear search"), !has("From") else {
            throw GalleryError.failed("Chat search starts on Search this Server with no stale action")
        }
        let title = "The badges are in."
        try query(" badges ")
        let clear = try find("Clear search")
        guard editor.accessibilityLabel() == label, scene.draft == " badges ", rows() == [title],
            clear.bounds.minX >= view.field.frame.maxX
        else { throw GalleryError.failed("A padded query matches, keeps its draft and clears outside the editor") }
        try key("@enter")
        guard view.window?.firstResponder === editor, !scene.modal, rows() == [title] else {
            throw GalleryError.failed("Return submits the query without opening the first result")
        }
        try key("@down")
        let row = try find(title)
        guard scene.focused?.id == row.id else { throw GalleryError.failed("Down reaches the first result") }
        try key("@enter")
        guard scene.modal, scene.state.panel == 2 else {
            throw GalleryError.failed("Down then Return opens the result")
        }
        try key("@escape")
        try choose(find("From"), "Tiny")
        let reset = try find("Clear filters")
        guard rows().isEmpty, shows("No results from Tiny"), scene.draft == " badges ",
            let ax = view.elements[reset.id], ax.isAccessibilityEnabled(), ax.accessibilityPerformPress()
        else { throw GalleryError.failed("Clear filters restores results through accessibility") }
        view.refresh()
        guard rows() == [title], scene.draft == " badges ", editor.string == " badges ",
            view.window?.firstResponder === editor
        else { throw GalleryError.failed("Clear filters preserved neither the query nor its focus") }
        try choose(find(title), "Show in chat")
        try press("Close result")
        guard !scene.modal, scene.focused?.id == row.id, scene.draft == " badges " else {
            throw GalleryError.failed("Closing a result restores its row and the query")
        }
        try save("Chat search result")
        try key("@escape")
        guard scene.draft.isEmpty, rows().isEmpty, shows("Search this Server") else {
            throw GalleryError.failed("Escape clears the search")
        }
    }

    private func checkPortraits() throws {
        try open("Avatars & badges", "Group")
        guard let tiny = scene.items.first(where: { $0.isPortrait && $0.title == "Tiny" }),
            let portrait = view.elements.values.first(where: { $0.accessibilityLabel() == tiny.title }),
            portrait.accessibilityRole() == .image, !portrait.accessibilityPerformPress(),
            let group = portrait.accessibilityParent() as? NSAccessibilityElement,
            group.accessibilityLabel()?.contains("Cove, Reed") == true,
            scene.items.contains(where: { $0.type == .text && $0.title == "+2" })
        else { throw GalleryError.failed("Overflow must retain the hidden Captains' accessible names") }
        try hover(tiny)
        guard view.tooltip.surface != nil else { throw GalleryError.failed("Captain hover name") }
        try press("Show overflow")
        guard !scene.items.contains(where: { $0.type == .text && $0.title == "+2" })
        else { throw GalleryError.failed("Short group still shows overflow") }

        try open("Avatars & badges", "Fallback")
        try click(find("Unread"), fraction: 0.999)
        guard scene.items.contains(where: { $0.type == .text && $0.title == "BL" }),
            scene.items.contains(where: { $0.type == .value && scene.text($0) == "99+" }),
            view.accessibilityChildren()?.compactMap({ $0 as? NSAccessibilityElement })
                .contains(where: { $0.accessibilityValue() as? String == "100 unread" }) == true
        else { throw GalleryError.failed("Initials and uncapped spoken count") }
        try press("Mark as read")
        guard scene.focused?.title == "Mark unread",
            !scene.items.contains(where: { $0.type == .value && $0.title == "count" })
        else { throw GalleryError.failed("Mark as read must hide the badge and preserve focus") }
    }

    private func checkDocumentGrid() throws {
        try open("Data grid", "Table")
        let rows = { scene.controls.filter { $0.action == .select && $0.semanticRole == .row }.map(\.title) }
        try press("Cove.png")
        try key("@tab")
        try key("@enter")
        guard rows() == ["Invite.txt", "Notes.md", "Plan.md"], scene.focused?.title == "Invite.txt",
            let end = scene.accessibleItems.first(where: { $0.type == .disabled && $0.title == "Next" }),
            view.elements[end.id]?.accessibilityPerformPress() == false,
            scene.items.contains(where: { $0.type == .text && $0.title == "Files 4–6 of 6" })
        else { throw GalleryError.failed("Last page, focus and disabled Next") }
        try press("Sort by name")
        guard rows() == ["Cove.png", "Beta.pdf", "Agenda.md"], try find("Cove.png").selected != 0,
            try view.elements[find("Sort by name").id]?.accessibilityValueDescription() == "Descending"
        else { throw GalleryError.failed("Sorting must retain the selected file by identity") }
        try key("@tab")
        try key("@down")
        try key("@space")
        guard try find("Beta.pdf").selected != 0 else { throw GalleryError.failed("Keyboard selection") }
        try press("Previous")
        guard rows() == ["Plan.md", "Notes.md", "Invite.txt"],
            !scene.controls.contains(where: { $0.title == "Previous" })
        else { throw GalleryError.failed("First page and disabled Previous") }
    }
}
