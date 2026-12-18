import AppKit

@MainActor final class Field: NSScrollView, NSTextViewDelegate {
    let editor = KitEditor(frame: .zero)
    private var generation = -1
    private var input: Input?
    private var shownHex: String?
    private var target: Command?
    private weak var host: GalleryView?
    let finder: Bool
    private let local: Bool
    var id: String? { target?.id }

    init(finder: Bool, local: Bool = false) {
        self.finder = finder
        self.local = local
        super.init(frame: .zero)
        borderType = .noBorder
        drawsBackground = false
        isHidden = true
        editor.configure()
        editor.delegate = self
        documentView = editor
        editor.advance = { [weak self] back in self?.host?.moveFocus(backwards: back) }
        editor.focused = { [weak self] in
            guard let self, let host = self.host else { return }
            host.scene.focus = self.target?.id
            if self.browserEditingField { host.browserAddress.begin(in: host) }
            host.refreshFocus()
        }
        editor.cancel = { [weak self] in self?.escape() }
    }

    required init?(coder: NSCoder) { nil }

    /// Command results link their AX element from updateAccessibility, so redraws leave the editor's AX alone.
    private var commandInput: Bool { input == .command && !local }

    private var browserEditingField: Bool {
        !finder && !local && host?.scene.current.title == GalleryBrowserAddress.page
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        let hit = super.hitTest(point)
        if hit != nil, browserEditingField, let host, !host.browserAddress.editing { return host }
        return hit
    }

    func align(in host: GalleryView, at target: Command?, palette: Palette) {
        self.host = host
        let scene = host.scene
        guard let target else {
            self.target = nil
            shownHex = nil
            if window?.firstResponder === editor { window?.makeFirstResponder(host) }
            isHidden = true
            return
        }
        self.target = target
        let kind = finder ? nil : Input(rawValue: target.value)
        let changed = !finder && (input != kind || generation != scene.generation)
        input = kind
        generation = scene.generation
        isHidden = false
        let enabled = target.type != .disabled
        editor.isEditable = enabled
        editor.isSelectable = enabled
        if !enabled && window?.firstResponder === editor { window?.makeFirstResponder(host) }
        editor.multiline = target.semanticRole == .editor
        editor.isChatComposer = kind == .message && scene.items.contains { $0.type == .composer }
        editor.placeholder = kind == .oneTimeCode || !enabled ? "" : (finder ? "Search" : target.title)
        if browserEditingField { editor.placeholder = "Search or enter a URL" }
        let font = kind == .oneTimeCode
            ? NSFont.monospacedSystemFont(ofSize: 17 * scene.textScale, weight: .semibold)
            : palette.fonts[finder || kind == .hex ? 7 : 0]
        if editor.isChatComposer {
            editor.styleMessage(palette, scale: scene.textScale, enabled: enabled)
            editor.describeMessage(target.title, enabled: enabled)
        } else {
            alignField(at: target, font: font, palette: palette, enabled: enabled)
        }
        let text = browserEditingField ? host.browserAddress.display(in: host)
            : local ? (changed ? "" : editor.string) : finder ? scene.query : scene.draft
        let updateText = kind != .hex || text != shownHex
        shownHex = kind == .hex ? text : nil
        if changed { editor.undoManager?.removeAllActions() }
        if changed || (updateText && !editor.hasMarkedText() && editor.string != text) {
            editor.replaceContent(text)
            editor.setSelectedRange(NSRange(location: (text as NSString).length, length: 0))
        }
        if editor.isChatComposer {
            editor.positionMessage(in: self, at: target.bounds, fitting: CGFloat(scene.state.editor_height))
        }
        if browserEditingField {
            configureBrowserEditor()
        } else if host.formStoryActive {
            FormStory.configure(editor, target: target, variant: scene.state.variant, count: scene.state.typed)
        } else if !editor.isChatComposer {
            editor.setAccessibilityHelp(nil)
        }
        if kind == .oneTimeCode {
            let slots = scene.items.filter { $0.type == .stroke && target.bounds.contains($0.bounds) }.map(\.bounds)
            FormStory.layoutCode(editor, slots: slots, font: font)
        }
        if !browserEditingField && !commandInput {
            editor.setAccessibilityExpanded(false)
            editor.setAccessibilityLinkedUIElements(nil)
        }
        editor.submit = kind == .notes ? nil : { [weak self] in self?.submit() }
        if browserEditingField {
            editor.handleKey = { [weak host] in
                guard let host, [51, 117].contains($0.keyCode),
                    $0.modifierFlags.intersection([.command, .control, .option, .shift]) == .shift
                else { return false }
                return host.browserAddress.removeHighlighted(in: host)
            }
        } else if kind == .hex {
            editor.handleKey = { [weak host, weak editor] event in
                guard let editor else { return false }
                return host?.handleHexKey(event, in: editor) ?? false
            }
        } else {
            editor.handleKey = nil
        }
        if finder || kind == .command || kind == .search || browserEditingField {
            editor.navigate = { [weak self] step in self?.navigate(step) }
        } else {
            editor.navigate = nil
        }
    }

    private func alignField(at target: Command, font: NSFont, palette: Palette, enabled: Bool) {
        frame = target.bounds
        editor.minSize = bounds.size
        editor.setFrameSize(CGSize(width: bounds.width, height: max(bounds.height, editor.bounds.height)))
        if editor.font != font { editor.font = font }
        editor.textColor = palette[enabled ? .text : .muted]
        editor.insertionPointColor = palette[.text]
        let lineHeight = input == .oneTimeCode ? bounds.height : min(24, bounds.height)
        editor.textContainerInset = CGSize(
            width: 0, height: max(1, (lineHeight - ceil(font.ascender - font.descender + font.leading)) / 2))
        if editor.defaultParagraphStyle != nil {
            editor.defaultParagraphStyle = nil
            editor.typingAttributes.removeValue(forKey: .paragraphStyle)
        }
        editor.setAccessibilityLabel(target.title)
        editor.setAccessibilityEnabled(enabled)
        if !commandInput { editor.setAccessibilityRole(editor.multiline ? .textArea : .textField) }
    }

    func textDidEndEditing(_ notification: Notification) {
        if browserEditingField, let host { host.browserAddress.end(in: host) }
        if input == .hex, target != nil { host?.commitHex(editor) }
    }

    func clearLocal() {
        editor.replaceContent("", resetHistory: true)
        editor.setSelectedRange(.init(location: 0, length: 0))
    }

    func textDidChange(_ notification: Notification) {
        if local, !editor.hasMarkedText(), let host, host.formStoryActive { host.scene.edit(host.scene.draft) }
        guard let scene = host?.scene, !local, !editor.hasMarkedText() else { return }
        if input == .hex { return }
        if browserEditingField, let host {
            host.browserAddress.edit(editor.string, in: host)
            return
        }
        if input == .oneTimeCode {
            let value = FormStory.code(editor.string)
            if value != editor.string {
                editor.replaceContent(value)
                editor.setSelectedRange(.init(location: value.utf16.count, length: 0))
            }
            scene.edit(value)
            return
        }
        if finder {
            scene.filter(editor.string)
            return
        }
        scene.edit(editor.string, editorHeight: messageHeight(in: scene))
    }

    func messageHeight(in scene: Scene) -> Int32 {
        guard input == .message, let shell = scene.items.last(where: { $0.type == .composer }) else { return 0 }
        return Int32(editor.composerHeight(width: shell.bounds.width, maxHeight: 84, scale: scene.textScale).rounded())
    }

    func textView(_ textView: NSTextView, shouldChangeTextIn affectedCharRange: NSRange, replacementString: String?)
        -> Bool
    {
        guard textView.isEditable else { return false }
        guard let replacementString, !textView.hasMarkedText() else { return true }
        if input == .hex {
            let text = (textView.string as NSString)
                .replacingCharacters(in: affectedCharRange, with: replacementString)
            return GalleryState.acceptsHexDraft(text)
        }
        if input == .oneTimeCode {
            let available = FormStory.codeLength - (textView.string.utf16.count - affectedCharRange.length)
            let value = FormStory.code(replacementString, limit: available)
            if value == replacementString { return true }
            if !value.isEmpty { textView.insertText(value, replacementRange: affectedCharRange) }
            return false
        }
        return editor.multiline || replacementString.rangeOfCharacter(from: .newlines) == nil
    }

    func submit() {
        guard let host else { return }
        let scene = host.scene
        if input == .command && !finder {
            CommandInput.commit(in: host)
        } else if browserEditingField {
            host.browserAddress.commit(in: host)
        } else if finder, let page = scene.visiblePages.first {
            scene.filter("")
            host.selectPage(page)
        } else if input == .hex {
            host.commitHex(editor)
        } else if !finder, let send = scene.controls.first(where: { $0.action == .submit }) {
            host.activate(send)
        } else if host.formStoryActive, let help = editor.accessibilityHelp(), input != .search {
            host.announce(help)
        } else if input == .search && GalleryChatSearch.submit(in: host) {
            return
        } else if !finder, let row = scene.controls.first(where: { $0.semanticRole == .row && $0.action != .open })
        {
            host.activate(row)
        }
    }

    private func escape() {
        guard let host else { return }
        if browserEditingField {
            host.browserAddress.escape(in: host)
            return
        }
        if input == .hex { host.commitHex(editor) }
        if finder && !host.scene.query.isEmpty {
            host.scene.filter("")
            return
        }
        if input == .command {
            let scene = host.scene
            if !scene.draft.isEmpty || scene.state.order != 0 || scene.state.selection != 0 {
                scene.edit("")
                return
            }
        } else if input == .search && !host.scene.draft.isEmpty {
            host.scene.edit("")
            return
        }
        host.cancelOperation(nil)
    }

    private func configureBrowserEditor() {
        editor.setAccessibilityRole(.comboBox)
        editor.setAccessibilityHelp("Use arrows to inspect suggestions, Return to open, or Shift-Delete to remove a visit.")
    }

    private func navigate(_ step: Int) {
        guard let host else { return }
        if browserEditingField {
            host.browserAddress.move(step, in: host)
            return
        }
        if input == .command && !finder {
            CommandInput.move(step, in: host)
            return
        }
        let rows = host.scene.controls.filter {
            finder ? $0.action == .open : $0.semanticRole == .row && $0.action != .open
        }
        if let row = step > 0 ? rows.first : rows.last { host.focus(row) }
    }
}
