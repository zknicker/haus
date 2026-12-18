import AppKit
import HausKit
import HausModels
import NovaClient

/// Files belong to the draft. Keep the strip and its scroll offset alive across transcript refreshes.
final class FileStrip: NSScrollView {
    private let row = NSView()
    private var ids: [String] = []
    private var preparing = false
    private(set) var filenames: [String] = []
    var remove: (String) -> Void = { _ in }

    override init(frame: NSRect) {
        super.init(frame: frame)
        drawsBackground = false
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
        row.subviews = []
        let side = KitMetrics.spacing * 16
        var x: CGFloat = 0
        for file in draft.attachments {
            let tile = DraftTile(file, side: side)
            tile.frame.origin.x = x
            tile.close.target = self
            tile.close.action = #selector(removeFile)
            row.addSubview(tile)
            x = tile.frame.maxX + KitMetrics.mediaGap
        }
        if preparing {
            let status = NSTextField(labelWithString: "Preparing…")
            status.sizeToFit()
            status.frame.origin = CGPoint(x: x, y: (side-status.frame.height)/2)
            row.addSubview(status)
        }
        row.frame.size = CGSize(width: row.subviews.last?.frame.maxX ?? 0, height: side)
        if let last = row.subviews.last { row.scrollToVisible(last.frame) }
    }

    fileprivate func focus(from button: NSButton, by step: Int) {
        let buttons = closeButtons
        guard let index = buttons.firstIndex(of: button), buttons.indices.contains(index + step) else { return }
        focus(buttons[index + step])
    }

    var closeButtons: [NSButton] { row.subviews.compactMap { ($0 as? DraftTile)?.close } }

    private func focus(_ close: NSButton) {
        window?.makeFirstResponder(close)
        row.scrollToVisible(close.superview?.frame ?? close.frame)
    }

    @objc private func removeFile(_ button: NSButton) {
        guard let id = button.identifier?.rawValue, let index = ids.firstIndex(of: id),
            closeButtons.contains(button) else { return }
        let name = filenames[index]
        remove(id)
        guard !ids.contains(id) else { return }
        let remaining = closeButtons
        if !remaining.isEmpty { focus(remaining[min(index, remaining.count - 1)]) }
        NSAccessibility.post(element: self, notification: .announcementRequested,
            userInfo: [.announcement: "Removed \(name)", .priority: NSAccessibilityPriorityLevel.medium.rawValue])
    }
}

private final class CloseButton: NSButton {
    override func keyDown(with event: NSEvent) {
        guard event.modifierFlags.intersection([.command, .option, .control, .shift]).isEmpty else {
            super.keyDown(with: event)
            return
        }
        let strip = enclosingScrollView as? FileStrip
        switch event.keyCode {
        case 51, 117: performClick(nil)
        case 123: strip?.focus(from: self, by: -1)
        case 124: strip?.focus(from: self, by: 1)
        default: super.keyDown(with: event)
        }
    }
}

private final class DraftTile: NSView {
    let close = CloseButton()
    override var isFlipped: Bool { true }

    @objc private func removeFromMenu() { close.performClick(nil) }

    init(_ file: DraftAttachment, side: CGFloat) {
        super.init(frame: .init(x: 0, y: 0, width: side, height: side))
        let space = KitMetrics.spacing
        let gap = space * 2.5
        let padding = space * 3 + 1
        let metadata = file.metadata
        let button = space * 5
        close.identifier = .init(file.id)
        close.toolTip = "Remove \(file.filename)"
        close.setAccessibilityLabel(close.toolTip)
        close.setAccessibilityHelp(metadata.stripMetadata)
        close.image = NSImage(systemSymbolName: "xmark", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 10, weight: .medium))
        close.isBordered = false
        close.imagePosition = .imageOnly
        if file.isImage, let image = NSImage(contentsOf: file.localURL) {
            let tile = ImageTile(frame: bounds)
            tile.image = image
            tile.setAccessibilityElement(false)
            addSubview(tile)
            close.frame = CGRect(x: side - button - space, y: space, width: button, height: button)
            close.contentTintColor = .white
            close.wantsLayer = true
            close.layer?.backgroundColor = NSColor.black.withAlphaComponent(0.55).cgColor
            KitCorners.clip(close, radius: KitMetrics.radius * 1.5)
        } else {
            let icon = NSImageView(frame: .init(x: padding, y: (side - 32) / 2, width: 32, height: 32))
            icon.image = NSWorkspace.shared.icon(for: metadata.contentType)
            icon.setAccessibilityElement(false)
            addSubview(icon)
            let name = NSTextField(labelWithString: file.filename)
            name.font = .systemFont(ofSize: 13, weight: .medium)
            name.lineBreakMode = .byTruncatingMiddle
            name.maximumNumberOfLines = 1
            name.toolTip = file.filename
            let detail = NSTextField(labelWithString: metadata.stripMetadata)
            detail.font = .systemFont(ofSize: 12)
            detail.textColor = .secondaryLabelColor
            let start = icon.frame.maxX + gap
            let reserved = start + gap + button + padding
            let width = min(64 * space - reserved, max(name.fittingSize.width, detail.fittingSize.width))
            frame.size.width = width + reserved
            name.frame = CGRect(x: start, y: side/2 - 19, width: width, height: 20)
            detail.frame = CGRect(x: start, y: side/2 + 3, width: width, height: 16)
            addSubview(name)
            addSubview(detail)
            close.frame = CGRect(x: bounds.width - button - padding, y: (side-button)/2, width: button, height: button)
            close.contentTintColor = .secondaryLabelColor
        }
        addSubview(close)
        let menu = NSMenu()
        menu.addItem(withTitle: "Remove", action: #selector(removeFromMenu), keyEquivalent: "").target = self
        self.menu = menu
    }

    required init?(coder: NSCoder) { nil }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.separatorColor.setStroke()
        KitCorners.path(bounds.insetBy(dx: 0.5, dy: 0.5), radius: KitMetrics.radius * 1.5 - 0.5).stroke()
    }
}
