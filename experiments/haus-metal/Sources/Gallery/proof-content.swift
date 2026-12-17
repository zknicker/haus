import AppKit

extension Proof {
    func checkContent() throws {
        try checkMarkdownLink()
        try checkCodeSelection()
        try checkToolOutput()
        try checkSourcePreview()
    }

    private func checkMarkdownLink() throws {
        try open("Markdown & links", "Web link")
        let (item, text) = try contentText(.markdown)
        let range = (text.string as NSString).range(of: "release notes")
        guard range.location != NSNotFound,
            let link = text.attributedString().attribute(.link, at: range.location, effectiveRange: nil) as? URL,
            link.absoluteString == "https://haus.chat",
            text.string == "Read the release notes before trying the beta."
        else { throw GalleryError.failed("Markdown links render as selectable, named links") }
        try choose(item, "Copy Markdown")
        guard view.clipboard.string(forType: .string) == item.title else {
            throw GalleryError.failed("Copy Markdown preserves the href and markup")
        }
        view.focus(item)
        text.clicked(onLink: link, at: range.location)
        guard scene.modal, scene.state.panel == 4 else { throw GalleryError.failed("Inline link preview") }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == item.id else {
            throw GalleryError.failed("Closing the inline preview returns to selectable text")
        }
        let action = try find("haus.chat")
        view.focus(action)
        try key("@enter")
        guard scene.modal, scene.state.panel == 4 else { throw GalleryError.failed("Link keyboard preview") }
        try key("@escape")
    }

    private func checkCodeSelection() throws {
        try open("Code & changes", "Snippet")
        let (body, text) = try contentText(.snippet)
        let selection = (text.string as NSString).range(of: "control_height :: 28")
        guard selection.location != NSNotFound, let scroll = view.readable[body.id], scroll.hasVerticalScroller
        else { throw GalleryError.failed("Long code exposes its last line in a scrollable view") }
        view.focus(body)
        text.scrollRangeToVisible(selection)
        guard scroll.contentView.bounds.minY > 0 else {
            throw GalleryError.failed("Scrolling to the final line left the code viewport at its start")
        }
        text.setSelectedRange(selection)
        guard text.selectedRange() == selection,
            (text.string as NSString).substring(with: text.selectedRange()) == "control_height :: 28"
        else {
            throw GalleryError.failed("AppKit did not retain the final-line selection")
        }
        try press("Copy code")
        guard scene.state.copied != 0, view.clipboard.string(forType: .string) == body.title else {
            throw GalleryError.failed("CodeBlock copy writes the complete snippet")
        }
        try save("Scrolled code snippet")
        try open("Code & changes", "Changes")
        try press("1 file changed   +1   −1")
        let (diff, _) = try contentText(.snippet)
        try choose(diff, "Copy code")
        guard view.clipboard.string(forType: .string) == diff.title,
            diff.title.contains("+  fill(c, box, .Accent, BUTTON_RADIUS)")
        else { throw GalleryError.failed("The expanded diff copies its exact two changed lines") }
        try press("1 file changed   +1   −1")
        guard view.readable[diff.id] == nil else { throw GalleryError.failed("Collapsed diff hides its code") }
    }

    private func checkToolOutput() throws {
        try open("Tools & sources", "Reasoning")
        let tool = try find("Read the component inventory")
        view.focus(tool)
        try key("@enter")
        let (body, _) = try contentText(.snippet)
        try choose(body, "Copy output")
        guard view.clipboard.string(forType: .string) == body.title, body.title.hasPrefix("$ bun run docs:list")
        else { throw GalleryError.failed("Nested tool copies its terminal output") }
        try press("Worked for 38s · 3 steps")
        view.renderer.finishDisclosure()
        guard view.readable[body.id] == nil else { throw GalleryError.failed("Collapsing work removes nested output") }
        try press("Worked for 38s · 3 steps")
        view.renderer.finishDisclosure()
        guard view.readable[body.id] != nil else { throw GalleryError.failed("Reopening work retains the expanded step") }
    }

    private func checkSourcePreview() throws {
        try open("Tools & sources", "Sources")
        let source = try find("Release notes · Haus")
        try choose(source, "Copy link")
        guard view.clipboard.string(forType: .string) == "https://haus.chat/changelog" else {
            throw GalleryError.failed("Copy the source URL rather than its title or host")
        }
        try choose(source, "Preview source")
        guard scene.modal, scene.items.contains(where: {
            $0.type == .text && $0.title == "https://haus.chat/changelog"
        }) else { throw GalleryError.failed("Open the selected source’s offline preview") }
        try save("Release notes source preview")
        try key("@escape")
        guard !scene.modal, scene.focused?.id == source.id else {
            throw GalleryError.failed("Source preview returns focus to its row")
        }
    }

    private func contentText(_ copy: Copy) throws -> (Command, Readable) {
        guard let item = scene.controls.first(where: { $0.semanticRole == .message && $0.copyContent == copy }),
            let text = view.readable[item.id]?.documentView as? Readable
        else { throw GalleryError.failed("Missing selectable content") }
        return (item, text)
    }
}
