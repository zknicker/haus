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
                    if let surface = target as? Surface { surface.refresh() }
                    else { target.needsDisplay = true }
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

@MainActor struct MessageDecorations {
    var avatar: ImageTile?
    var quote: NSButton?
    var quoteWidth: CGFloat = 0
    var attachments: AttachmentStrip?
    var messageID: String?
    var reactions: ReactionPile?
    var claim: ClaimChip?
    var code: [NSButton] = []
    var tasks: [TaskBranchButton] = []

    func remove() {
        avatar?.removeFromSuperview()
        claim?.removeFromSuperview()
        quote?.removeFromSuperview()
        attachments?.removeFromSuperview()
        reactions?.removeFromSuperview()
        for button in code { button.removeFromSuperview() }
        for button in tasks { button.removeFromSuperview() }
    }

    func place(for row: MessageRow, in view: NSView) {
        avatar?.frame.origin.y = row.box.minY
        if let quote {
            let width = min(view.bounds.width * 0.525, quoteWidth)
            quote.frame = CGRect(x: row.end ? row.box.maxX - width : row.box.minX,
                                 y: row.box.minY - 36, width: width, height: 36)
        }
        if let reactions {
            reactions.frame.origin = .init(x: row.end ? row.box.maxX - reactions.frame.width : row.box.minX,
                                          y: row.box.maxY + row.mediaHeight + row.claimHeight)
        }
        if let claim {
            claim.frame.size.width = min(claim.intrinsicWidth, max(80, view.bounds.width * 0.75))
            claim.frame.origin = .init(x: row.end ? row.box.maxX - claim.frame.width : row.box.minX,
                                       y: row.box.maxY + row.mediaHeight + 4)
        }
        for (button, block) in zip(code, row.code) {
            button.frame = CGRect(x: block.box.maxX - 23, y: block.box.minY + 1, width: 22, height: 20)
        }
        TaskBranchButton.place(tasks, for: row, in: view)
    }
}

extension Transcript {
    func reactionPile(_ messageID: String) -> ReactionPile? {
        rowDecorations.lazy.compactMap(\.reactions).first { $0.messageID == messageID }
    }

    func control(_ key: NSUserInterfaceItemIdentifier) -> NSButton? {
        for row in rowDecorations {
            if row.quote?.identifier == key { return row.quote }
            if row.claim?.identifier == key { return row.claim }
            if let button = row.code.first(where: { $0.identifier == key }) { return button }
            if let branch = row.tasks.first(where: { $0.identifier == key }) { return branch }
            if let sticker = row.reactions?.stickers.first(where: { $0.identifier == key }) { return sticker }
            if let tile = row.attachments?.documentView?.subviews.first(where: { $0.identifier == key }) as? NSButton {
                return tile
            }
        }
        return nil
    }

    func decorate(in surface: Surface, switched: Bool) {
        let strips = switched ? [] : rowDecorations.compactMap(\.attachments)
        var previous: [String: MessageDecorations] = [:]
        if !switched {
            for row in rowDecorations {
                if let id = row.messageID { previous[id] = row }
            }
        }
        movingStickers.removeAll()
        view.highlight?.removeFromSuperview()
        for row in rowDecorations { row.remove() }
        let palette = Palette(surface.scene)
        let client = surface.client
        rowDecorations = rows.map { row in
            var local = MessageDecorations(messageID: row.message.id)
            if !row.end && !row.follows {
                let avatar = ImageTile(frame: .init(x: 8, y: 0, width: 30, height: 30))
                avatar.clipRadius = KitMetrics.identityRadius(for: avatar.bounds.width)
                avatar.image = NSImage(systemSymbolName: "person.crop.square.fill", accessibilityDescription: nil)
                avatar.imageScaling = .scaleProportionallyUpOrDown
                avatar.contentTintColor = palette[.muted]
                avatar.setAccessibilityElement(false)
                local.avatar = avatar
                view.addSubview(avatar)
                if let path = row.message.author.avatar {
                    media.load(path, into: avatar) { try await client.avatar(path) }
                }
            }
            if row.quoted, let quote = row.message.quote {
                let text = quote.content.split(whereSeparator: \.isWhitespace).joined(separator: " ")
                let title = text.isEmpty ? "Attachment" : text
                let button = NSButton(title: title, target: self, action: #selector(jump))
                local.quoteWidth = max(64, CGFloat(KitMetrics.labelWidth(title)) + 32)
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
                local.quote = button
                view.addSubview(button)
            }
            if let frame = attachmentFrame(row) {
                let previous = strips.first { $0.message.sameRow(as: row.message) }
                local.attachments = attach(row, in: surface, frame: frame, offset: previous?.documentVisibleRect.minX ?? 0)
            }
            if let posted = row.message.posted, !posted.reactions.isEmpty {
                let pile = ReactionPile(posted, surface: surface, palette: palette, previous: previous[posted.id])
                local.reactions = pile
                view.addSubview(pile)
            }
            if let posted = row.message.posted, let claim = posted.visibleClaim {
                let chip = ClaimChip(posted, claim: claim, client: client, palette: palette)
                chip.target = self
                chip.action = #selector(editClaim)
                local.claim = chip
                view.addSubview(chip)
            }
            local.code = codeButtons(for: row, color: palette[.text])
            local.tasks = row.message.tasks.map { TaskBranchButton($0, palette: palette, target: self) }
            for button in local.tasks { view.addSubview(button) }
            local.place(for: row, in: view)
            return local
        }
        for local in rowDecorations {
            for button in local.code { view.addSubview(button) }
        }
    }

    func placeDecorations() -> Bool {
        let frames = rows.map(attachmentFrame)
        guard rows.count == rowDecorations.count,
            rows.indices.allSatisfy({
                (rowDecorations[$0].attachments != nil) == (frames[$0] != nil) &&
                    rowDecorations[$0].code.count == rows[$0].code.count
            }) else { return false }
        view.highlight?.removeFromSuperview()
        for i in rows.indices {
            let local = rowDecorations[i]
            local.place(for: rows[i], in: view)
            if let frame = frames[i] { local.attachments?.place(at: frame) }
        }
        return true
    }

    @objc private func jump(_ button: NSButton) {
        guard let key = button.identifier?.rawValue,
            let row = rows.first(where: { "quote/" + ($0.message.id ?? $0.message.nonce) == key }),
            let id = row.message.quote?.id else { return }
        surface?.client.jumpToMessage(id)
    }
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
