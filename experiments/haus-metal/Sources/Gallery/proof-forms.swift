import AppKit

extension Proof {
    func checkForms() throws {
        try checkDeviceCode()
        try checkGroupedFields()
        try checkSearchField()
        try checkValidationAfterSave()
    }

    private func checkValidationAfterSave() throws {
        try open(FormStory.page, "Validation")
        let field = view.field.editor
        try click(find("Captain name"))
        func receipt() -> Bool { scene.items.contains { $0.type == .value && $0.title == "submitted" } }
        try insert("Ada", editor: field)
        try enter(field)
        guard scene.submitted == "Ada", field.string.isEmpty, view.window?.firstResponder === field, receipt() else {
            throw GalleryError.failed("Valid Captain name submits, resets and keeps focus")
        }
        try insert("Bo", editor: field)
        try enter(field)
        guard scene.submitted == "Ada", !receipt(),
            scene.items.contains(where: { $0.type == .text && $0.title == FormStory.validation })
        else { throw GalleryError.failed("A short new name shows validation, not the old receipt, and refuses Return") }
        field.selectAll(nil)
        field.delete(nil)
        guard scene.draft.isEmpty, !receipt() else { throw GalleryError.failed("Deleting the edit keeps the old receipt gone") }
        try insert("   ", editor: field)
        guard !receipt() else { throw GalleryError.failed("Whitespace keeps the old receipt gone") }
        try insert("Bob", editor: field)
        try enter(field)
        guard scene.submitted == "Bob", field.string.isEmpty else {
            throw GalleryError.failed("A corrected name submits the new value")
        }
    }

    private func checkDeviceCode() throws {
        try open(FormStory.page, "Code")
        let control = try find("Device login code")
        let field = view.field.editor
        try click(control)
        guard view.window?.firstResponder === field,
            field.accessibilityLabel() == "Device login code",
            field.accessibilityRole() == .textField,
            field.accessibilityHelp() == FormStory.codeHelp,
            scene.items.filter({ $0.type == .stroke && control.bounds.contains($0.bounds) }).count == 8
        else { throw GalleryError.failed("Eight visual code slots with one accessible field") }

        try insert("ab-12", editor: field)
        try enter(field)
        guard scene.draft == "AB12", scene.submitted.isEmpty, scene.state.sent == 0,
            !scene.controls.contains(where: { $0.action == .submit }),
            scene.items.contains(where: { $0.type == .text && $0.title == FormStory.codeHelp })
        else { throw GalleryError.failed("Incomplete Device code must not submit") }
        try save("Device code incomplete")

        try formKey(field, code: 123, characters: "\u{F702}", flags: .shift)
        guard field.selectedRange() == NSRange(location: 3, length: 1) else {
            throw GalleryError.failed("Shift-Left selects the previous slot")
        }
        try insert("z", editor: field)
        guard scene.draft == "AB1Z" else { throw GalleryError.failed("Selection replacement in code slots") }

        field.selectAll(nil)
        guard field.selectedRange() == NSRange(location: 0, length: 4) else {
            throw GalleryError.failed("Select all spans both code groups")
        }
        let pasteboard = NSPasteboard.withUniqueName()
        defer { pasteboard.releaseGlobally() }
        pasteboard.clearContents()
        guard pasteboard.setString("cd34-ef56 ! ignored", forType: .string) else {
            throw GalleryError.failed("Private pasteboard setup")
        }
        _ = field.readSelection(from: pasteboard, type: .string)
        guard scene.draft == "CD34EF56", field.string == "CD34EF56",
            field.accessibilityValue() == "CD34EF56",
            field.selectedRange() == NSRange(location: 8, length: 0)
        else { throw GalleryError.failed("Device paste normalizes, replaces and caps at eight slots") }
        try save("Device code complete")
        try enter(field)
        guard scene.submitted == "CD34EF56", scene.state.sent == 1, field.string.isEmpty,
            !scene.controls.contains(where: { $0.action == .submit })
        else { throw GalleryError.failed("Valid Device code submits once and resets") }
    }

    private func checkGroupedFields() throws {
        try open(FormStory.page, FormStory.group)
        let name = view.field.editor
        let note = view.formNote.editor
        guard let group = view.accessibilityChildren()?.compactMap({ $0 as? NSAccessibilityElement })
            .first(where: { $0.accessibilityRole() == .group && $0.accessibilityLabel() == FormStory.group }),
            let children = group.accessibilityChildren(), children.contains(where: { ($0 as AnyObject) === name }),
            children.contains(where: { ($0 as AnyObject) === note }),
            name.accessibilityLabel() == "Project name", note.accessibilityLabel() == "Project description",
            note.accessibilityHelp() == "Optional."
        else { throw GalleryError.failed("Named fieldset owns both independently labeled editors") }

        try press("Project name")
        func errorShown() -> Bool { scene.items.contains { $0.type == .text && $0.title == FormStory.validation } }
        try insert("ab", editor: name)
        guard name.accessibilityHelp() == nil, !errorShown() else {
            throw GalleryError.failed("Project name is not validated before Save")
        }
        try press("Save Project")
        guard scene.submitted.isEmpty, scene.state.sent == 0, errorShown(),
            name.accessibilityHelp() == FormStory.validation, view.window?.firstResponder === name
        else { throw GalleryError.failed("Refused Save shows the error, explains it and focuses Project name") }
        try save("Project name error")
        try insert("   ", editor: name)
        guard errorShown(), name.accessibilityHelp() == FormStory.validation else {
            throw GalleryError.failed("Whitespace does not satisfy Project name")
        }
        name.selectAll(nil)
        try insert("ab", editor: name)
        try key("@tab")
        guard view.window?.firstResponder === note else { throw GalleryError.failed("Tab enters the second editor") }
        try insert("Keep selection", editor: note)
        guard scene.draft == "ab", note.string == "Keep selection" else {
            throw GalleryError.failed("Project description owns a separate value")
        }
        try key("@back")
        guard view.window?.firstResponder === name else {
            throw GalleryError.failed("Shift-Tab restores the first editor")
        }
        try insert("c", editor: name)
        let saveAction = try find("Save Project")
        try press("Enabled")
        guard !name.isEditable, !note.isEditable, !name.isSelectable, !note.isSelectable,
            !name.isAccessibilityEnabled(), !note.isAccessibilityEnabled(),
            !scene.controls.contains(where: { $0.action == .edit || $0.action == .submit }),
            let disabledSave = view.elements[saveAction.id], !disabledSave.isAccessibilityEnabled(),
            !disabledSave.accessibilityPerformPress(), scene.submitted.isEmpty
        else { throw GalleryError.failed("Disabled fieldset has no editable descendants or submit action") }
        view.activate(saveAction)
        guard scene.state.sent == 0, scene.draft == "abc", note.string == "Keep selection" else {
            throw GalleryError.failed("A stale submit does not bypass disabled or clear values")
        }
        try save("Project form disabled")
        try press("Enabled")
        try press("Project name")
        try key("@tab")
        try key("@tab")
        guard scene.focused?.title == "Save Project" else { throw GalleryError.failed("Tab leaves the form fields for Save") }
        try key("@enter")
        guard scene.submitted == "abc\nKeep selection", scene.state.sent == 1, name.string.isEmpty,
            note.string.isEmpty
        else { throw GalleryError.failed("Grouped form commits both fields exactly once") }
    }

    private func checkSearchField() throws {
        try open(FormStory.page, "Search")
        let search = try find("Search files")
        let field = view.field.editor
        try click(search, at: CGPoint(x: search.bounds.minX-18, y: search.bounds.midY))
        guard view.window?.firstResponder === field, field.accessibilityLabel() == "Search files" else {
            throw GalleryError.failed("Search icon padding focuses the labeled input")
        }
        try insert("plan", editor: field)
        guard scene.controls.contains(where: { $0.title == "Planning" }),
            !scene.controls.contains(where: { $0.title == "Release" })
        else { throw GalleryError.failed("Search results respond to the field value") }
        try press("Clear search")
        guard view.window?.firstResponder === field, field.string.isEmpty,
            scene.controls.contains(where: { $0.title == "Release" }),
            !scene.controls.contains(where: { $0.title == "Clear search" })
        else { throw GalleryError.failed("Clear search restores results and the input focus") }
        field.undoManager?.undo()
        guard field.string.isEmpty, scene.query.isEmpty, scene.draft.isEmpty else {
            throw GalleryError.failed("Undo must not resurrect a cleared search")
        }
    }

    private func formKey(_ field: NSTextView, code: UInt16, characters: String, flags: NSEvent.ModifierFlags) throws {
        guard let window = view.window, window.firstResponder === field,
            let event = NSEvent.keyEvent(
                with: .keyDown, location: .zero, modifierFlags: flags, timestamp: 0,
                windowNumber: window.windowNumber, context: nil, characters: characters,
                charactersIgnoringModifiers: characters, isARepeat: false, keyCode: code)
        else { throw GalleryError.failed("Form keyboard focus") }
        field.keyDown(with: event)
    }
}
