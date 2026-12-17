import AppKit
import HausKit
import HausModels
import ImageIO
import NovaClient

@MainActor final class TranscriptMedia {
    private var loads: [String: Task<Void, Never>] = [:]
    private(set) var images: [String: NSImage] = [:]
    private var targets: [String: NSHashTable<NSView>] = [:]

    func reset() {
        for load in loads.values { load.cancel() }
        loads.removeAll()
        images.removeAll()
        targets.removeAll()
    }

    func preview(_ file: DraftAttachment, into tile: ImageTile) {
        if images[file.id] == nil { images[file.id] = NSImage(contentsOf: file.localURL) }
        tile.image = images[file.id]
    }

    func confirm(_ staged: [DraftAttachment], as files: [AttachmentMetadata]) {
        for (local, file) in zip(staged, files)
        where local.filename == file.filename && local.sizeBytes == file.sizeBytes && file.image {
            if let image = images.removeValue(forKey: local.id) { images[file.id] = image }
        }
    }

    func load(_ key: String, into target: NSView, bytes: @escaping @MainActor () async throws -> Data) {
        if let image = images[key] { (target as? NSImageView)?.image = image; return }
        if targets[key] == nil { targets[key] = .weakObjects() }
        targets[key]?.add(target)
        guard loads[key] == nil else { return }
        loads[key] = Task { [weak self] in
            defer {
                if !Task.isCancelled {
                    self?.loads[key] = nil
                    self?.targets[key] = nil
                }
            }
            do {
                let data = try await bytes()
                let cg = try await thumbnail(data, side: 480)
                try Task.checkCancellation()
                let image = NSImage(cgImage: cg, size: .zero)
                self?.images[key] = image
                for target in self?.targets[key]?.allObjects ?? [] {
                    (target as? NSImageView)?.image = image
                    target.needsDisplay = true
                }
            } catch {
                if !Task.isCancelled {
                    for target in self?.targets[key]?.allObjects ?? [] {
                        (target.superview as? AttachmentButton)?.showFile()
                    }
                    print("Message image unavailable", error.localizedDescription)
                }
            }
        }
    }
}

@concurrent func thumbnail(_ data: Data, side: Int) async throws -> CGImage {
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: side,
    ]
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
        let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else { throw CocoaError(.fileReadCorruptFile) }
    return image
}

extension Transcript {
    func control(_ key: NSUserInterfaceItemIdentifier) -> NSButton? {
        for child in decorations {
            if let button = child as? NSButton, button.identifier == key { return button }
            let options: [NSView] = (child as? ReactionPile)?.stickers ?? (child as? NSScrollView)?.documentView?.subviews ?? []
            if let found = options.first(where: { $0.identifier == key }) as? NSButton { return found }
        }
        return nil
    }

    func decorate(in surface: Surface, switched: Bool) {
        let strips = switched ? [] : decorations.compactMap { $0 as? AttachmentStrip }
        view.highlight?.removeFromSuperview()
        for child in decorations { child.removeFromSuperview() }
        decorations = []
        let palette = Palette(surface.scene)
        let client = surface.client
        for row in rows {
            if !row.end && !row.follows {
                let avatar = ImageTile(frame: .init(x: 8, y: row.box.minY, width: 30, height: 30))
                avatar.clipRadius = KitMetrics.identityRadius(for: avatar.bounds.width)
                avatar.image = NSImage(systemSymbolName: "person.crop.square.fill", accessibilityDescription: nil)
                avatar.imageScaling = .scaleProportionallyUpOrDown
                avatar.contentTintColor = palette[.muted]
                avatar.setAccessibilityElement(false)
                install(avatar)
                if let path = row.message.author.avatar {
                    media.load(path, into: avatar) { try await client.avatar(path) }
                }
            }
            if row.quoted, let quote = row.message.quote {
                let text = quote.content.split(whereSeparator: \.isWhitespace).joined(separator: " ")
                let title = text.isEmpty ? "Attachment" : text
                let button = NSButton(title: title, target: self, action: #selector(jump))
                let w = min(view.bounds.width * 0.525, max(64, CGFloat(KitMetrics.labelWidth(title)) + 32))
                button.frame = CGRect(x: row.end ? row.box.maxX - w : row.box.minX, y: row.box.minY - 36, width: w, height: 36)
                button.identifier = .init("quote/" + (row.message.id ?? row.message.nonce))
                button.setAccessibilityLabel("Jump to \(quote.author.name)’s message, \(title)")
                button.isBordered = false
                button.font = .systemFont(ofSize: 13)
                button.contentTintColor = palette[.muted]
                button.lineBreakMode = .byTruncatingTail
                button.wantsLayer = true
                button.layer?.cornerRadius = KitMetrics.bubbleRadius
                button.layer?.borderWidth = 1
                button.layer?.borderColor = palette[.line].cgColor
                button.toolTip = title
                install(button)
            }
            if !row.message.attachments.isEmpty {
                let previous = strips.first { $0.message.sameRow(as: row.message) }
                attach(row, in: surface, offset: previous?.documentVisibleRect.minX ?? 0)
            }
            if let posted = row.message.posted, !posted.reactions.isEmpty {
                let pile = ReactionPile(posted, viewer: client.viewerID, client: client, palette: palette)
                pile.frame.origin = .init(x: row.end ? row.box.maxX - pile.frame.width : row.box.minX,
                                          y: row.box.maxY + row.mediaHeight + 5)
                install(pile)
            }
        }
    }

    func install(_ child: NSView) {
        decorations.append(child)
        view.addSubview(child)
    }

    @objc private func jump(_ button: NSButton) {
        guard let key = button.identifier?.rawValue,
            let row = rows.first(where: { "quote/" + ($0.message.id ?? $0.message.nonce) == key }),
            let id = row.message.quote?.id else { return }
        surface?.client.jumpToMessage(id)
    }
}

extension KitMetrics {
    static func identityRadius(for size: CGFloat) -> CGFloat { radius * size / 16 }
}

final class ImageTile: NSImageView {
    var clipRadius = KitMetrics.radius * 1.5

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func draw(_ dirtyRect: NSRect) {
        KitCorners.path(bounds, radius: clipRadius).addClip()
        guard let image, image.size.width > 0, image.size.height > 0 else {
            NSImage(systemSymbolName: "photo", accessibilityDescription: nil)?.draw(
                in: CGRect(x: bounds.midX - 12, y: bounds.midY - 12, width: 24, height: 24))
            return
        }
        if image.isTemplate { super.draw(dirtyRect); return }
        let scale = max(bounds.width / image.size.width, bounds.height / image.size.height)
        let w = image.size.width * scale
        let h = image.size.height * scale
        image.draw(in: CGRect(x: bounds.midX - w/2, y: bounds.midY - h/2, width: w, height: h),
                   from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    }
}
