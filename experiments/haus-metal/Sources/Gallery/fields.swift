import AppKit

@MainActor final class Field: NSScrollView, NSTextViewDelegate {
    let editor = KitEditor(frame: .zero)
    private var generation = -1
    private var input: Input?
    private var target: Command?
    private weak var host: GalleryView?
    let finder: Bool

    init(finder: Bool) {
        self.finder = finder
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
            host.refreshFocus()
        }
        editor.cancel = { [weak self] in self?.escape() }
    }

    required init?(coder: NSCoder) { nil }

    func align(in host: GalleryView, at target: Command?, palette: Palette) {
        self.host = host
        let scene = host.scene
        guard let target else {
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
        frame = target.bounds
        editor.multiline = target.semanticRole == .editor
        editor.minSize = bounds.size
        editor.setFrameSize(CGSize(width: bounds.width, height: max(bounds.height, editor.bounds.height)))
        editor.setAccessibilityLabel(target.title)
        editor.placeholder = finder ? "Search" : target.title
        let font = palette.fonts[finder ? 7 : 0]
        if editor.font != font { editor.font = font }
        editor.textColor = palette[.text]
        editor.insertionPointColor = palette[.text]
        editor.textContainerInset = CGSize(
            width: 0,
            height: max(1, (min(24, bounds.height) - ceil(font.ascender - font.descender + font.leading)) / 2))
        let text = finder ? scene.query : scene.draft
        if changed { editor.undoManager?.removeAllActions() }
        if changed || (!editor.hasMarkedText() && editor.string != text) {
            editor.replaceContent(text)
            editor.setSelectedRange(NSRange(location: (text as NSString).length, length: 0))
        }
        editor.submit = kind == .notes ? nil : { [weak self] in self?.submit() }
        if finder || kind == .command || kind == .search {
            editor.navigate = { [weak self] step in self?.navigate(step) }
        } else {
            editor.navigate = nil
        }
    }

    func textDidChange(_ notification: Notification) {
        guard let scene = host?.scene, !editor.hasMarkedText() else { return }
        if finder {
            scene.filter(editor.string)
            return
        }
        if let container = editor.textContainer, let layout = editor.layoutManager {
            layout.ensureLayout(for: container)
            let line = max(1, layout.defaultLineHeight(for: editor.font!))
            let height = layout.usedRect(for: container).height
            scene.edit(editor.string, lines: Int(ceil(height / line)))
        } else {
            scene.edit(editor.string)
        }
    }

    func textView(_ textView: NSTextView, shouldChangeTextIn affectedCharRange: NSRange, replacementString: String?)
        -> Bool
    {
        guard let replacementString, !textView.hasMarkedText() else { return true }
        if input == .oneTimeCode {
            return replacementString.allSatisfy(\.isNumber)
                && (textView.string as NSString).length - affectedCharRange.length + replacementString.utf16.count
                    <= 6
        }
        return editor.multiline || replacementString.rangeOfCharacter(from: .newlines) == nil
    }

    func submit() {
        guard let host else { return }
        let scene = host.scene
        if finder, let page = scene.visiblePages.first {
            scene.filter("")
            host.selectPage(page)
        } else if !finder, let send = scene.controls.first(where: { $0.action == .submit }) {
            host.activate(send)
        } else if !finder, let row = scene.controls.first(where: { $0.semanticRole == .row && $0.action != .open })
        {
            host.activate(row)
        }
    }

    private func escape() {
        guard let host else { return }
        if finder && !host.scene.query.isEmpty {
            host.scene.filter("")
            return
        }
        if (input == .search || input == .command) && !host.scene.draft.isEmpty {
            host.scene.edit("")
            return
        }
        host.cancelOperation(nil)
    }

    private func navigate(_ step: Int) {
        guard let host else { return }
        let rows = host.scene.controls.filter {
            finder ? $0.action == .open : $0.semanticRole == .row && $0.action != .open
        }
        if let row = step > 0 ? rows.first : rows.last { host.focus(row) }
    }
}

extension GalleryView {
    func installFields() {
        addSubview(finder)
        addSubview(field)
        datePicker.datePickerStyle = .textFieldAndStepper
        datePicker.datePickerElements = .yearMonthDay
        datePicker.target = self
        datePicker.action = #selector(didPickDate)
        datePicker.isHidden = true
        addSubview(datePicker)
        colorWell.target = self
        colorWell.action = #selector(pickedColor)
        colorWell.isHidden = true
        addSubview(colorWell)
        registerForDraggedTypes([.fileURL])
    }

    func alignFields() {
        let palette = Palette(scene)
        let name: NSAppearance.Name = scene.light == 0 ? .darkAqua : .aqua
        if appearance?.name != name { appearance = NSAppearance(named: name) }
        if scene.fitReceipt(alignReadable(palette)) { _ = alignReadable(palette) }
        alignColor()
        finder.align(in: self, at: scene.controls.first { $0.action == .search }, palette: palette)
        field.align(in: self, at: scene.controls.first { $0.action == .edit }, palette: palette)
        if let date = scene.controls.first(where: { $0.action == .date }) {
            datePicker.datePickerStyle = date.value == 2 ? .clockAndCalendar : .textFieldAndStepper
            datePicker.datePickerElements = date.value == 1 ? [.yearMonthDay, .hourMinute] : .yearMonthDay
            datePicker.frame = date.bounds
            datePicker.isHidden = false
            if datePicker.dateValue != scene.date { datePicker.dateValue = scene.date }
            datePicker.setAccessibilityLabel(date.title)
        } else {
            datePicker.isHidden = true
        }
    }

    @objc private func didPickDate() { scene.pickDate(datePicker.dateValue) }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        guard scene.controls.contains(where: { $0.action == .attach && $0.value != 0 }) else { return [] }
        return .copy
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        guard draggingEntered(sender) == .copy,
            let url = sender.draggingPasteboard.readObjects(
                forClasses: [NSURL.self],
                options: [.urlReadingFileURLsOnly: true])?.first as? URL
        else { return false }
        scene.attach(url.lastPathComponent)
        return true
    }
}
