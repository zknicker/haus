import AppKit

@MainActor enum FormStory {
    static let page = "Text fields"
    static let group = "Project details"
    static let groupVariant: Int32 = 4
    static let validation = "Use at least three characters."
    static let codeHelp = "Enter all eight letters or numbers."
    static let codeLength = 8

    static func code(_ text: String, limit: Int = codeLength) -> String {
        let ascii = text.utf8.lazy.filter { (48...57).contains($0) || (65...90).contains($0) || (97...122).contains($0) }
            .prefix(max(0, limit))
            .map { (97...122).contains($0) ? $0 - 32 : $0 }
        return String(decoding: Array(ascii), as: UTF8.self)
    }

    static func layoutCode(_ editor: NSTextView, slots: [CGRect], font: NSFont) {
        guard slots.count == codeLength, let storage = editor.textStorage, !editor.hasMarkedText() else { return }
        let glyph = ("A" as NSString).size(withAttributes: [.font: font]).width
        editor.textContainerInset.width = floor((slots[0].width - glyph) / 2) - 1
        guard storage.length <= codeLength else { return }
        for i in 0..<storage.length {
            let advance = i+1 < slots.count ? slots[i+1].midX - slots[i].midX - glyph : 0
            let attributes = storage.attributes(at: i, effectiveRange: nil)
            if (attributes[.kern] as? CGFloat) != advance {
                storage.addAttribute(.kern, value: advance, range: NSRange(location: i, length: 1))
            }
        }
    }

    static func projectNameInvalid(_ state: GalleryState) -> Bool { state.notice != 0 && state.typed < 3 }

    static func configure(_ editor: NSTextView, target: Command, state: GalleryState) {
        editor.setAccessibilityIdentifier(target.id)
        editor.setAccessibilityRole(target.semanticRole == .editor ? .textArea : .textField)
        switch Input(rawValue: target.value) {
        case .oneTimeCode: editor.setAccessibilityHelp(codeHelp)
        case .field where state.variant == 2: editor.setAccessibilityHelp(validation)
        case .field where state.variant == groupVariant && projectNameInvalid(state):
            editor.setAccessibilityHelp(validation)
        case .notes where state.variant == groupVariant: editor.setAccessibilityHelp("Optional.")
        default: editor.setAccessibilityHelp(nil)
        }
    }
}

extension GalleryView {
    var formStoryActive: Bool { scene.story == .story42_fields }

    func editor(for item: Command) -> KitEditor {
        formStoryActive && item.id == formNote.id ? formNote.editor : field.editor
    }

    var formGroupBox: CGRect? {
        guard formStoryActive, scene.state.variant == FormStory.groupVariant, let legend = scene.items.last(where: { $0.type == .text && $0.title == FormStory.group }) else {
            return nil
        }
        return scene.items.last(where: { $0.type == .card && $0.bounds.contains(legend.bounds) })?.bounds
    }

    func handleFormAction(_ item: Command) -> Bool {
        guard formStoryActive, item.action == .submit || item.action == .clear else { return false }
        guard let action = scene.controls.first(where: { $0.id == item.id && $0.action == item.action }) else {
            return true
        }
        if action.action == .submit, scene.state.variant == FormStory.groupVariant {
            // Return during IME composition belongs to the input method; the draft is not final yet.
            guard !field.editor.hasMarkedText(), !formNote.editor.hasMarkedText() else { return true }
            guard scene.state.typed >= 3 else {
                scene.send(.notice, 1)
                focus(scene.controls.first { $0.action == .edit && $0.value == Input.field.rawValue })
                announce(FormStory.validation)
                return true
            }
            if scene.state.notice != 0 { scene.send(.notice, 0) }
            let note = formNote.editor.string.trimmingCharacters(in: .whitespacesAndNewlines)
            if !note.isEmpty { scene.edit(scene.draft + "\n" + note) }
            formNote.clearLocal()
        }
        scene.send(action)
        focus(scene.controls.first { $0.action == .edit })
        return true
    }
}
