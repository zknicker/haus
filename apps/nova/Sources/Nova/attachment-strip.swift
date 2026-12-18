import AppKit
import HausKit
import HausModels
import UniformTypeIdentifiers

extension Transcript {
    func attachmentFrame(_ row: MessageRow) -> CGRect? {
        let content = CGFloat(row.message.attachments.count) * AttachmentStrip.step - KitMetrics.mediaGap
        let width = min(content, view.bounds.width - 72)
        guard width > 0 else { return nil }
        let rect = CGRect(x: row.end ? row.box.maxX - width : row.box.minX, y: row.box.maxY + 7,
                          width: width, height: KitMetrics.mediaHeight)
        return view.backingAlignedRect(rect, options: .alignAllEdgesNearest)
    }

    func attach(_ row: MessageRow, in surface: Surface, frame: CGRect, offset: CGFloat) -> AttachmentStrip {
        let files = row.message.attachments
        let images = files.filter(\.image)
        let step = AttachmentStrip.step
        let content = CGFloat(files.count) * step - KitMetrics.mediaGap
        let strip = AttachmentStrip(frame: frame, message: row.message)
        strip.documentView = NSView(frame: .init(x: 0, y: 0, width: content, height: KitMetrics.mediaHeight))
        view.addSubview(strip)
        if offset > 0 { strip.scroll(to: offset) }
        for (i, file) in (images + files.filter { !$0.image }).enumerated() {
            let button = AttachmentButton(file, in: row.message.posted, surface: surface)
            button.frame.origin.x = CGFloat(i) * step
            strip.documentView?.addSubview(button)
            guard file.image else { continue }
            if let staged = row.message.staged.first(where: { $0.id == file.id }) {
                media.preview(staged, into: button.tile)
                if button.tile.image == nil { button.showFile() }
            } else if let message = row.message.posted {
                media.load(file.id, into: button.tile) { [client = surface.client] in
                    let url = try await client.file(file, in: message)
                    return try Data(contentsOf: url, options: .mappedIfSafe)
                }
            }
        }
        return strip
    }
}

final class AttachmentButton: NSButton {
    let tile = ImageTile()
    private weak var surface: Surface?
    private let file: AttachmentMetadata
    private let message: ChatMessage?
    private let palette: Palette
    private var mark: NSImage?
    private var tracking: NSTrackingArea?

    init(_ file: AttachmentMetadata, in message: ChatMessage?, surface: Surface) {
        let pending = message == nil
        self.surface = surface
        self.file = file
        self.message = message
        palette = Palette(surface.scene)
        super.init(frame: CGRect(x: 0, y: 0, width: KitMetrics.mediaWidth, height: KitMetrics.mediaHeight))
        title = ""
        isBordered = false
        identifier = .init(file.id)
        toolTip = file.filename
        target = self
        action = #selector(choose)
        isEnabled = !pending
        setAccessibilityLabel((pending ? "" : "Open ") + file.filename)
        wantsLayer = true
        KitCorners.clip(self, radius: KitMetrics.radius * 1.5)
        if file.image {
            tile.frame = bounds
            tile.setAccessibilityElement(false)
            addSubview(tile)
        } else { showFile() }
        if !pending {
            let menu = NSMenu()
            menu.addItem(withTitle: "Download", action: #selector(download), keyEquivalent: "").target = self
            self.menu = menu
        }
    }

    required init?(coder: NSCoder) { nil }
    override var acceptsFirstResponder: Bool { isEnabled }

    func showFile() {
        tile.removeFromSuperview()
        mark = NSWorkspace.shared.icon(for: file.contentType)
        setAccessibilityLabel((isEnabled ? "Download " : "") + file.filename)
        setAccessibilityHelp(file.stripMetadata)
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        palette[.line].setStroke()
        KitCorners.path(bounds.insetBy(dx: 0.5, dy: 0.5), radius: KitMetrics.radius * 1.5 - 0.5).stroke()
        guard let mark else { return }
        let content = bounds.insetBy(dx: 12, dy: 12)
        mark.draw(in: .init(x: content.minX, y: content.minY, width: 36, height: 36),
                  from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        let metadata = CGRect(x: content.minX, y: content.maxY - 15, width: content.width, height: 15)
        (file.stripMetadata as NSString).draw(in: metadata, withAttributes: [
            .font: NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .regular),
            .foregroundColor: palette[.muted],
        ])

        let font = NSFont.systemFont(ofSize: 14, weight: .medium)
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byWordWrapping
        let name = NSAttributedString(string: file.filename, attributes: [
            .font: font, .foregroundColor: palette[.text], .paragraphStyle: paragraph,
        ])
        let line = ceil(font.ascender - font.descender + font.leading)
        let size = CGSize(width: content.width, height: 2 * line)
        let options: NSString.DrawingOptions = [.usesLineFragmentOrigin, .truncatesLastVisibleLine]
        let height = min(size.height, ceil(name.boundingRect(with: size, options: options).height))
        name.draw(with: .init(x: content.minX, y: metadata.minY - height - 2, width: size.width, height: height),
                  options: options)
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let hover = NSTrackingArea(rect: .zero, options: [.activeInKeyWindow, .inVisibleRect, .mouseEnteredAndExited],
                                   owner: self)
        addTrackingArea(hover)
        tracking = hover
    }

    override func mouseEntered(with event: NSEvent) {
        if mark != nil, isEnabled { layer?.backgroundColor = palette[.default_hover].cgColor }
    }

    override func mouseExited(with event: NSEvent) { layer?.backgroundColor = nil }

    @objc private func choose() {
        guard isEnabled, let surface, let message else { return }
        if tile.superview == nil { download() }
        else { surface.viewer.open(message, selected: file, from: self, in: surface) }
    }

    @objc private func download() {
        if let message { surface?.save(file, in: message) }
    }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        reveal()
        return true
    }

    func reveal() {
        (enclosingScrollView as? AttachmentStrip)?.reveal(self)
        scrollToVisible(bounds)
    }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 123 || event.keyCode == 124, let siblings = superview?.subviews,
            let index = siblings.firstIndex(of: self) {
            let next = index + (event.keyCode == 123 ? -1 : 1)
            if siblings.indices.contains(next) { window?.makeFirstResponder(siblings[next]) }
        } else {
            super.keyDown(with: event)
        }
    }
}

final class AttachmentStrip: NSScrollView {
    let message: TranscriptEntry
    static let step = KitMetrics.mediaWidth + KitMetrics.mediaGap
    private let fade = CAGradientLayer()
    private var horizontalScroll = false

    init(frame: NSRect, message: TranscriptEntry) {
        self.message = message
        super.init(frame: frame)
        drawsBackground = false
        borderType = .noBorder
        horizontalScrollElasticity = .none
        setAccessibilityLabel("Message attachments")
        wantsLayer = true
        fade.startPoint = CGPoint(x: 0, y: 0.5)
        fade.endPoint = CGPoint(x: 1, y: 0.5)
        NotificationCenter.default.addObserver(
            self, selector: #selector(endScroll), name: NSScrollView.didEndLiveScrollNotification, object: self)
    }

    required init?(coder: NSCoder) { nil }

    private var limit: CGFloat { max(0, (documentView?.bounds.width ?? 0) - contentView.bounds.width) }

    func reveal(_ button: AttachmentButton) {
        guard !documentVisibleRect.contains(button.frame) else { return }
        scroll(to: button.frame.minX)
    }

    func place(at frame: CGRect) {
        guard self.frame != frame else { return }
        let offset = documentVisibleRect.minX
        self.frame = frame
        scroll(to: offset)
    }

    override func scrollWheel(with event: NSEvent) {
        let x = event.scrollingDeltaX
        let y = event.scrollingDeltaY
        if x != 0 || y != 0 { horizontalScroll = abs(x) > abs(y) }
        guard limit > 0, horizontalScroll else { nextResponder?.scrollWheel(with: event); return }
        if event.phase.isEmpty && event.momentumPhase.isEmpty && !event.hasPreciseScrollingDeltas {
            scroll(to: contentView.bounds.minX - x * Self.step)
            snap()
        } else {
            super.scrollWheel(with: event)
        }
    }

    override func reflectScrolledClipView(_ clip: NSClipView) {
        super.reflectScrolledClipView(clip)
        let leading = clip.bounds.minX > 0.5
        let trailing = clip.bounds.minX < limit - 0.5
        guard leading || trailing, bounds.width > 0 else { layer?.mask = nil; return }
        let length = min(0.5, 32 / bounds.width)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        fade.frame = bounds
        fade.colors = [
            leading ? NSColor.clear.cgColor : NSColor.black.cgColor, NSColor.black.cgColor,
            NSColor.black.cgColor, trailing ? NSColor.clear.cgColor : NSColor.black.cgColor,
        ]
        fade.locations = [0, NSNumber(value: Double(length)), NSNumber(value: Double(1 - length)), 1]
        layer?.mask = fade
        CATransaction.commit()
    }

    @objc private func endScroll(_ notification: Notification) { snap() }

    private func snap() {
        let offset = contentView.bounds.minX
        let tile = (offset / Self.step).rounded() * Self.step
        let edge = limit
        scroll(to: abs(offset - edge) < abs(offset - tile) ? edge : tile)
    }

    fileprivate func scroll(to offset: CGFloat) {
        contentView.scroll(to: CGPoint(x: min(limit, max(0, offset)), y: 0))
        reflectScrolledClipView(contentView)
    }
}

extension AttachmentMetadata {
    var contentType: UTType {
        let mime = mediaType.components(separatedBy: ";")[0].trimmingCharacters(in: .whitespaces)
        let declared = UTType(mimeType: mime)
        if let declared, declared != .data, declared != .plainText, mime != "application/octet-stream" {
            return declared
        }
        return UTType(filenameExtension: (filename as NSString).pathExtension) ?? declared ?? .data
    }

    var stripMetadata: String {
        let label: String?
        if let ext = filename.range(of: #"\.[a-z0-9]{1,5}$"#, options: [.regularExpression, .caseInsensitive]) {
            label = filename[ext].dropFirst().uppercased()
        } else {
            let subtype = mediaType.components(separatedBy: ";")[0].split(separator: "/").last
            let detail = subtype?.trimmingCharacters(in: .whitespaces) ?? ""
            label = detail.range(of: #"^[a-z0-9]{2,5}$"#, options: .regularExpression) == nil
                ? nil : detail.uppercased()
        }
        let bytes = Double(sizeBytes)
        let size: String?
        switch sizeBytes {
        case ..<0: size = nil
        case ..<1024: size = "\(sizeBytes) B"
        case ..<1_048_576: size = "\(Int((bytes / 1024).rounded())) KB"
        case ..<1_073_741_824: size = String(format: "%.1f MB", bytes / 1_048_576)
        default: size = String(format: "%.1f GB", bytes / 1_073_741_824)
        }
        return [label, size].compactMap { $0 }.joined(separator: " · ")
    }
}
