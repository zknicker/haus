import AppKit
import HausKit
import NovaClient

extension Surface {
    func installComposer() {
        editor.configure()
        editor.multiline = true
        editor.isChatComposer = true
        editor.font = .systemFont(ofSize: KitMetrics.bodySize)
        editor.setMessageStyle()
        editor.placeholder = "Message"
        editor.delegate = self
        editor.focused = { [weak self] in self?.setComposerFocus(true) }
        editor.resigned = { [weak self] in self?.setComposerFocus(false) }
        editor.submit = { [weak self] in
            guard let self, commands.isHidden, editingChat == client.chatID else { return }
            client.send()
        }
        editor.cancel = { [weak self] in self?.client.cancelReply() }
        editor.advance = { [weak self] back in
            guard let self else { return }
            if back { window?.selectPreviousKeyView(editor) } else { window?.selectNextKeyView(editor) }
        }
        editor.registerForDraggedTypes([.fileURL])
        editor.receiveFiles = { [weak self] board in self?.receive(board) ?? false }
        editorScroll.drawsBackground = false
        editorScroll.borderType = .noBorder
        editorScroll.hasVerticalScroller = true
        editorScroll.scrollerStyle = .overlay
        editorScroll.autohidesScrollers = true
        editorScroll.documentView = editor
        files.remove = { [weak self] id in
            guard let self else { return }
            client.removeAttachment(id)
            window?.makeFirstResponder(editor)
        }
        addSubview(editorScroll)
        addSubview(files)
        mentions.install(in: self)
        editor.handleKey = { [weak self] event in
            guard let self else { return false }
            return mentions.handleKey(event, in: self)
        }
    }

    private func setComposerFocus(_ focused: Bool) {
        scene.composerFocused = focused
        if window != nil { draw() }
    }

    func measureComposer() -> Bool {
        guard let item = scene.controls.first(where: { $0.action == .editor }) else {
            editingChat = nil
            mentions.restore("", in: editor, resetHistory: true)
            return false
        }
        let switched = editingChat != client.chatID
        let ink = Palette(scene)[.text]
        if editor.insertionPointColor != ink {
            editor.textColor = ink
            editor.insertionPointColor = ink
        }
        editingChat = client.chatID
        if switched || !editor.hasMarkedText() {
            mentions.restore(client.draft.text, in: editor, resetHistory: switched)
        }
        let width = scene.controlFrame(item).bounds.width
        let next = editor.composerHeight(width: width, maxHeight: bounds.height * 0.5)
        guard scene.editorHeight != next else { return false }
        scene.editorHeight = next
        return true
    }

    var messageFrame: CGRect? {
        guard var frame = scene.controls.first(where: { $0.action == .transcript })?.bounds else { return nil }
        frame.size.height += renderer.composer.topOffset
        return frame
    }

    func advanceComposer(by seconds: Float) {
        guard renderer.composer.active else { return }
        scene.projectComposer(renderer.composer, advance: seconds)
        for button in buttons {
            let control = scene.controls[button.tag]
            if [.attach, .send, .cancelReply].contains(control.action) { button.frame = control.bounds }
        }
        positionComposer()
        if let frame = messageFrame { transcript.fitComposer(frame) }
        actions.reposition(in: self)
    }

    func alignComposer() {
        files.show(client.draft)
        let item = scene.controls.first { $0.action == .editor }
        editorScroll.isHidden = item == nil
        mentions.align(in: self, anchor: item.map { scene.controlFrame($0).bounds })
        guard item != nil else { files.isHidden = true; return }
        positionComposer(force: true)
        let label = "Message \(client.selected?.sidebarTitle ?? client.selectedTask?.title ?? "")"
        editor.setAccessibilityLabel(label)
        editor.setAccessibilityHelp(client.draft.replyTarget.map { "Replying to \($0.author.name). Escape to cancel." })
    }

    private func positionComposer(force: Bool = false) {
        guard let item = scene.controls.first(where: { $0.action == .editor }) else { return }
        if let strip = scene.controls.first(where: { $0.action == .files }) {
            let visible = renderer.composer.visibleFiles(strip.bounds, above: item.bounds)
            if files.frame != visible { files.frame = visible }
            files.alphaValue = visible.height / strip.bounds.height
            files.isHidden = visible.isEmpty
        } else { files.isHidden = true }
        if !force { mentions.move(to: scene.controlFrame(item).bounds, in: self) }
        if force || editorScroll.frame != item.bounds || editorScroll.contentView.bounds.minY != 0 {
            editor.positionMessage(in: editorScroll, at: item.bounds, fitting: scene.editorViewport)
        }
    }

    func attachFiles() {
        guard let window, let chatID = client.chatID, client.selected?.isReadOnly != true else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.prompt = "Attach"
        panel.beginSheetModal(for: window) { [weak self] result in
            guard let self, result == .OK, client.chatID == chatID else { return }
            client.addAttachments(panel.urls)
            window.makeFirstResponder(editor)
        }
    }

    private func receive(_ board: NSPasteboard) -> Bool {
        guard client.chatID != nil, client.selected?.isReadOnly != true else { return false }
        let urls = board.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]
        if let urls, !urls.isEmpty {
            client.addAttachments(urls)
        } else if board.availableType(from: [.string, .rtf, .rtfd, .html]) != nil {
            return false
        } else if let png = board.data(forType: .png) {
            client.addImage(png)
        } else if let tiff = board.data(forType: .tiff),
            let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
        {
            client.addImage(png)
        } else { return false }
        return true
    }
}
