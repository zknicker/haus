import AppKit

extension Proof {
    func press(_ name: String) throws { try click(find(name)) }

    func open(_ title: String, _ variant: String? = nil) throws {
        guard let page = scene.pages.first(where: { $0.title == title }) else { throw GalleryError.failed(title) }
        try click(page)
        if let variant {
            guard let tab = scene.controls.first(where: { $0.action == .variant && $0.title == variant }) else {
                throw GalleryError.failed(variant)
            }
            try click(tab)
        }
    }

    func choose(_ control: Command, _ title: String) throws {
        if control.action == .menu {
            if view.activeMenu?.owner.id != control.id { try click(control) }
            guard let menu = view.activeMenu, menu.owner.id == control.id,
                let index = menu.options.firstIndex(where: { $0.title == title && $0.menuEnabled }),
                menu.surface.visibleRows.contains(index)
            else { throw GalleryError.failed("Missing visible menu item \(control.title) / \(title)") }
            try clickMenuRow(menu, index)
            guard view.activeMenu == nil else { throw GalleryError.failed("Menu didn't commit \(title)") }
            print("Anchored menu", control.title, title)
            return
        }
        let point = view.convert(CGPoint(x: control.bounds.midX, y: control.bounds.midY), to: nil)
        guard
            let event = NSEvent.mouseEvent(
                with: .rightMouseDown, location: point,
                modifierFlags: [], timestamp: 0, windowNumber: view.window!.windowNumber,
                context: nil, eventNumber: 1, clickCount: 1, pressure: 1),
            let hit = view.hitTest(view.superview?.convert(point, from: nil) ?? point)
        else { throw GalleryError.failed("Menu target") }
        if view.scene.menus[control.id]?.contains(where: { $0.semanticRole == .popup }) == true {
            guard hit is Readable else { throw GalleryError.failed("Missed the selectable text") }
            hit.rightMouseDown(with: event)
            guard scene.modal else { throw GalleryError.failed("Context did not open") }
            if title != "Message actions" { try press(title) }
            return
        }
        guard let menu = (view.readable[control.id]?.documentView ?? view).menu(for: event),
            let item = menu.item(withTitle: title), item.isEnabled
        else {
            throw GalleryError.failed("Missing menu item \(control.title) / \(title)")
        }
        menu.performActionForItem(at: menu.index(of: item))
        print("Menu", control.title, title)
    }

    func insert(_ text: String, editor: NSTextView) throws {
        guard view.window?.firstResponder === editor else { throw GalleryError.failed("Missing text focus") }
        editor.insertText(text, replacementRange: editor.selectedRange())
    }

    func enter(_ editor: NSTextView, shift: Bool = false) throws {
        guard
            let event = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: shift ? .shift : [], timestamp: 0,
                windowNumber: view.window!.windowNumber, context: nil, characters: "\r",
                charactersIgnoringModifiers: "\r", isARepeat: false, keyCode: 36)
        else { throw GalleryError.failed("Return") }
        editor.keyDown(with: event)
    }

    func checkTextAndMenus() throws {
        try open("AI chat")
        let answer = try find("The unread badges are in.")
        try choose(answer, "Copy message")
        guard view.clipboard.string(forType: .string) == answer.title, !scene.modal else {
            throw GalleryError.failed("Copy message from menu")
        }
        try choose(answer, "Add reaction")
        try validateControls()
        try save("Reaction picker")
        try key("@right")
        try key("@right")
        guard scene.focused?.title == "Heart" else { throw GalleryError.failed("Emoji focus") }
        try key("@space")
        guard !scene.modal, try find("Heart").selected == 1 else { throw GalleryError.failed("Reaction picker") }
        try press("Heart")
        guard !scene.controls.contains(where: { $0.title == "Heart" }) else {
            throw GalleryError.failed("Remove reaction")
        }
        try choose(answer, "Reply")
        _ = try find("Cancel reply")
        try press("Cancel reply")
        try press("Attach file")
        _ = try find("Remove attachment")
        try press("Remove attachment")
        try choose(answer, "Add reaction")
        try key("@escape")
        guard scene.modal, scene.focused?.title == "Add reaction" else { throw GalleryError.failed("Parent menu") }
        try key("@escape")
        guard scene.focused?.id == answer.id else { throw GalleryError.failed("Menu focus return") }
        let field = view.field.editor
        let input = try find("Message #product")
        try click(input, at: CGPoint(x: input.bounds.minX + 9, y: input.bounds.minY - 5))
        guard view.window?.firstResponder === field else { throw GalleryError.failed("Prompt padding focus") }
        guard !scene.controls.contains(where: { $0.action == .submit }) else {
            throw GalleryError.failed("Empty submit")
        }
        field.setMarkedText(
            "に", selectedRange: NSRange(location: 1, length: 0), replacementRange: field.selectedRange())
        view.refresh()
        guard field.hasMarkedText(), field.string == "に", scene.draft.isEmpty else {
            throw GalleryError.failed("A redraw clobbered or published marked text")
        }
        field.insertText("Try the", replacementRange: field.markedRange())
        let compact = view.field.frame.height
        try enter(field, shift: true)
        try insert("new build", editor: field)
        guard scene.draft == "Try the\nnew build", view.field.frame.height > compact else {
            throw GalleryError.failed("Multiline input \(scene.draft) \(compact) \(view.field.frame.height)")
        }
        try save("Multiline")
        try enter(field)
        guard scene.submitted == "Try the\nnew build", scene.draft.isEmpty, view.field.frame.height == compact
        else {
            throw GalleryError.failed("Submit and shrink")
        }
        try choose(find("Sent message"), "Copy message")
        guard view.clipboard.string(forType: .string) == scene.submitted else {
            throw GalleryError.failed("Copy message")
        }
        try save("Sent")
        try choose(answer, "Reply")
        try press("Attach file")
        try press("Message #product")
        try insert("First line\nSecond line\nThird line\nFourth line", editor: field)
        try enter(field)
        try validateControls()
        guard scene.sentContext.contains("Blippy"), scene.sentContext.contains("Brief.pdf"),
            try find("Sent message").bounds.height > 56
        else { throw GalleryError.failed("Reply and attachment") }
        try save("Sent reply")
        try press("Sent messages")
        guard scene.modal, scene.history.contains("new build"), scene.history.contains("Fourth line") else {
            throw GalleryError.failed("Message history")
        }
        try key("@escape")
        try press("Message #product")
        try insert(String(repeating: "Line\n", count: 32), editor: field)
        try enter(field)
        try validateControls()
        try press("Show full message")
        try validateControls()
        try key("@escape")
        try open("AI chat", "Offline")
        try press("Message #product")
        try insert("Send later", editor: field)
        try enter(field)
        guard scene.submitted.isEmpty, scene.draft == "Send later" else {
            throw GalleryError.failed("Offline draft")
        }
        try press("Reconnect")
        try press("Send")
        guard scene.submitted == "Send later" else { throw GalleryError.failed("Reconnect") }
        try open("Prompt input")
        guard let prompt = scene.controls.first(where: { $0.action == .edit }) else { throw GalleryError.failed("Message") }
        try click(prompt)
        try insert("Hello Haus", editor: field)
        let initial = scene.controlFrame(prompt).bounds
        try exerciseComposerMotion()
        let expanded = scene.controlFrame(prompt).bounds
        guard scene.draft == "Hello Haus\n", expanded.maxY == initial.maxY,
            initial.height == 46, expanded.height == 113.5, view.window?.firstResponder === field
        else { throw GalleryError.failed("Command-Return at fixed baseline \(initial), \(expanded)") }
        try key("@backspace")
        guard scene.controlFrame(prompt).bounds == initial else { throw GalleryError.failed("Backspace to one line") }
        try open("Prompt input", "Failed")
        let retry = scene.draft
        try press("Retry send")
        guard !retry.isEmpty, scene.submitted == retry else { throw GalleryError.failed("Retry") }
        try open("Home composer")
        try choose(find("Model"), "GPT-5.6 Sol")
        try choose(find("Device"), "MacBook Pro")
        try choose(find("Project"), "product")
        for (picker, expected) in [("Model", "GPT-5.6 Sol"), ("Device", "MacBook Pro"), ("Project", "product")] {
            let control = try find(picker)
            guard view.elements[control.id]?.accessibilityValue() as? String == expected else {
                throw GalleryError.failed("Home picker \(picker) did not retain \(expected)")
            }
        }
        try checkHomeRepository()
        try press("Start a Task")
        try insert("Compare the two builds", editor: field)
        try enter(field)
        guard scene.submitted == "Compare the two builds" else { throw GalleryError.failed("Task") }
        try open("Attachments")
        view.focus(try find("Cove.png"))
        try key("@enter")
        try validateControls()
        guard scene.modal, scene.controls.count == 1, scene.focused?.title == "Close preview" else {
            throw GalleryError.failed("Modal containment")
        }
        try save("Preview")
        try key("@escape")
        guard !scene.modal && scene.focused?.title == "Cove.png" else { throw GalleryError.failed("Return focus") }
        try choose(find("Cove.png"), "Remove")
        guard !scene.controls.contains(where: { $0.title == "Cove.png" }) else {
            throw GalleryError.failed("Remove")
        }
        try open("Decisions")
        try choose(find("AI chat"), "Copy name")
        _ = try find("Friday afternoon")
        try open("Decisions", "Custom answer")
        try press("Reply to Blippy")
        try insert("Monday at 10", editor: field)
        try press("Send answer")
        guard scene.submitted == "Monday at 10", view.field.isHidden,
            !scene.controls.contains(where: { $0.action == .submit })
        else { throw GalleryError.failed("Decision") }
        print("Verified local drafting, picker and context menus, preview focus, Decision and pasteboard")
    }

    private func checkHomeRepository() throws {
        let repo = try find("Repository")
        guard !scene.controls.contains(where: { $0.title == "Base branch" }) else {
            throw GalleryError.failed("Base branch without a repository")
        }
        try choose(repo, "haus/haus")
        let selectedRepo = try find("Repository")
        let branch = try find("Base branch")
        guard scene.focused?.id == selectedRepo.id, branch.bounds.minX >= selectedRepo.bounds.maxX,
            branch.bounds.midY == selectedRepo.bounds.midY,
            view.elements[branch.id]?.accessibilityValue() as? String == "main"
        else { throw GalleryError.failed("Repository selection did not reveal its default branch in the picker row") }
        try key("@tab")
        guard scene.focusRing == branch.id else { throw GalleryError.failed("Base branch tab order") }
        try key("@down")
        try key("@end")
        try key("@enter")
        guard scene.focusRing == branch.id, view.elements[branch.id]?.accessibilityValue() as? String == "preview"
        else { throw GalleryError.failed("Base branch keyboard selection") }
        try choose(selectedRepo, "haus/haus")
        guard view.elements[branch.id]?.accessibilityValue() as? String == "preview" else {
            throw GalleryError.failed("Reselecting the repository cleared its branch")
        }
        try key("@down")
        try key("@end")
        try key("@enter")
        guard scene.focusRing == repo.id, view.elements[repo.id]?.accessibilityValue() as? String == "haus/website",
            view.elements[branch.id]?.accessibilityValue() as? String == "main"
        else { throw GalleryError.failed("Changing the repository did not reset its branch and return focus") }
        try save("Home repository selection")
        try choose(find("Repository"), "No repo")
        guard scene.focused?.id == repo.id, !scene.controls.contains(where: { $0.id == branch.id }) else {
            throw GalleryError.failed("Clearing the repository did not remove Base branch and return focus")
        }
    }

    func checkAccessibility() throws {
        try open("Presence")
        let slider = try find("Intensity")
        guard let ax = view.elements[slider.id], ax.accessibilityRole() == .slider,
            ax.accessibilityPerformIncrement(), scene.state.amount == 73,
            ax === view.elements[slider.id], ax.accessibilityPerformDecrement(),
            scene.state.amount == 68
        else { throw GalleryError.failed("AX slider") }
        try open("Selection", "Radio")
        guard !ax.accessibilityPerformIncrement(), scene.state.amount == 68,
            let radio = view.elements[try find("Mentions").id], radio.accessibilityRole() == .radioButton,
            radio.accessibilityPerformPress(), scene.state.selection == 1, radio.accessibilityValue() as? Int == 1
        else {
            throw GalleryError.failed("AX radio or stale slider")
        }
        radio.setAccessibilityFocused(true)
        guard scene.focused?.title == "Mentions" else { throw GalleryError.failed("AX focus") }
        try key("@left")
        guard scene.focused?.title == "All activity", scene.state.selection == 0 else {
            throw GalleryError.failed("Arrow")
        }
        try open("Buttons")
        let button = try find("Continue")
        try press("Enabled")
        guard let disabled = view.elements[button.id], !disabled.isAccessibilityEnabled(),
            !disabled.accessibilityPerformPress(),
            scene.state.trigger == 0
        else { throw GalleryError.failed("AX disabled button") }
        try press("Find component")
        try insert("matErials", editor: view.finder.editor)
        guard scene.visiblePages.map(\.title) == ["Materials"] else { throw GalleryError.failed("Find component") }
        try enter(view.finder.editor)
        guard scene.current.title == "Materials", scene.query.isEmpty else {
            throw GalleryError.failed("Find result")
        }
        print("Verified accessibility roles, disabled and stale actions, value changes, focus and search")
    }
}
