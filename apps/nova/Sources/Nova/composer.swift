import AppKit
import HausKit
import NovaClient

extension Surface {
    func installComposer() {
        editor.configure()
        editor.multiline = true
        editor.font = .systemFont(ofSize: KitMetrics.bodySize)
        editor.placeholder = "Message"
        editor.delegate = self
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
        editorScroll.drawsBackground = false
        editorScroll.borderType = .noBorder
        editorScroll.documentView = editor
        files.remove = { [weak self] id in
            guard let self else { return }
            client.removeAttachment(id)
            window?.makeFirstResponder(editor)
        }
        addSubview(editorScroll)
        addSubview(files)
    }

    func measureComposer() -> Bool {
        guard let item = scene.controls.first(where: { $0.action == .editor }) else {
            editingChat = nil
            editor.replaceContent("", resetHistory: true)
            return false
        }
        let switched = editingChat != client.chatID
        editingChat = client.chatID
        if switched || !editor.hasMarkedText() {
            editor.replaceContent(client.draft.text, resetHistory: switched)
        }
        editorScroll.frame = item.bounds
        editor.minSize = item.bounds.size
        editor.setFrameSize(CGSize(width: item.bounds.width, height: max(editor.frame.height, item.bounds.height)))
        guard let layout = editor.layoutManager, let container = editor.textContainer else { return false }
        layout.ensureLayout(for: container)
        let height = max(layout.usedRect(for: container).maxY, layout.extraLineFragmentRect.maxY)
        let next = Float(min(118, max(23, ceil(height))))
        guard scene.editorHeight != next else { return false }
        scene.editorHeight = next
        return true
    }

    func alignComposer() {
        let strip = scene.controls.first { $0.action == .files }
        files.isHidden = strip == nil
        if let strip { files.frame = strip.bounds }
        files.show(client.draft)
        let item = scene.controls.first { $0.action == .editor }
        editorScroll.isHidden = item == nil
        guard let item else { return }
        editorScroll.frame = item.bounds
        editor.minSize = item.bounds.size
        editor.sizeToFit()
        editor.textContainerInset.height = max(0, (item.bounds.height - 18) / 2) * (item.bounds.height <= 23 ? 1 : 0)
        let label = "Message \(client.selected?.sidebarTitle ?? client.selectedTask?.title ?? "")"
        editor.setAccessibilityLabel(label)
        editor.setAccessibilityHelp(client.draft.replyTarget.map { "Replying to \($0.author.name). Escape to cancel." })
        editor.receiveFiles = client.selected == nil ? nil : { [weak self] board in self?.receive(board) ?? false }
    }

    func attachFiles() {
        guard let window, let chat = client.selected, !chat.isReadOnly else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.prompt = "Attach"
        panel.beginSheetModal(for: window) { [weak self] result in
            guard let self, result == .OK, client.selected?.id == chat.id else { return }
            client.addAttachments(panel.urls)
            window.makeFirstResponder(editor)
        }
    }

    private func receive(_ board: NSPasteboard) -> Bool {
        guard client.selected?.isReadOnly == false else { return false }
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

final class FileStrip: NSScrollView {
    private let row = NSStackView()
    private(set) var filenames: [String] = []
    private var ids: [String] = []
    private var preparing = false
    var remove: (String) -> Void = { _ in }

    override init(frame: NSRect) {
        super.init(frame: frame)
        drawsBackground = false
        row.orientation = .horizontal
        row.spacing = 8
        documentView = row
        setAccessibilityLabel("Message attachments")
    }

    required init?(coder: NSCoder) { nil }

    func show(_ draft: Conversation.Draft) {
        let next = draft.attachments.map(\.id)
        guard next != ids || preparing != draft.preparingAttachments else { return }
        filenames = draft.attachments.map(\.filename)
        ids = next
        preparing = draft.preparingAttachments
        for child in row.arrangedSubviews { child.removeFromSuperview() }
        for file in draft.attachments {
            let preview = NSImageView()
            preview.image = file.isImage ? NSImage(contentsOf: file.localURL) : NSImage(systemSymbolName: "doc", accessibilityDescription: nil)
            preview.imageScaling = .scaleProportionallyUpOrDown
            preview.widthAnchor.constraint(equalToConstant: 36).isActive = true
            preview.heightAnchor.constraint(equalToConstant: 36).isActive = true
            let name = NSTextField(labelWithString: file.filename)
            name.maximumNumberOfLines = 1
            name.lineBreakMode = .byTruncatingMiddle
            name.widthAnchor.constraint(lessThanOrEqualToConstant: 144).isActive = true
            let close = NSButton(image: NSImage(systemSymbolName: "xmark", accessibilityDescription: nil)!, target: self, action: #selector(removeFile))
            close.isBordered = false
            close.identifier = .init(file.id)
            close.toolTip = "Remove \(file.filename)"
            close.setAccessibilityLabel(close.toolTip)
            close.widthAnchor.constraint(equalToConstant: 28).isActive = true
            let chip = NSStackView(views: [preview, name, close])
            chip.edgeInsets = .init(top: 5, left: 6, bottom: 5, right: 6)
            chip.wantsLayer = true
            chip.layer?.cornerRadius = 12
            chip.layer?.backgroundColor = NSColor.quaternaryLabelColor.cgColor
            row.addArrangedSubview(chip)
        }
        if preparing { row.addArrangedSubview(NSTextField(labelWithString: "Preparing…")) }
        row.frame.size = row.fittingSize
        row.layoutSubtreeIfNeeded()
        if let last = row.arrangedSubviews.last { row.scrollToVisible(last.frame) }
    }

    @objc private func removeFile(_ sender: NSButton) {
        if let id = sender.identifier?.rawValue { remove(id) }
    }
}
