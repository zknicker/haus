import AppKit
import HausModels

extension Parity {
    private struct Files: Decodable {
        let messageText: String
        let paths, filenames: [String]?
        let messageID: String?
    }
    private struct Delivered: Encodable {
        let messageID: String
        let pendingFilenames: [String]
        let attachments: [AttachmentMetadata]
        let pendingOffset, confirmedOffset: CGFloat
    }
    private struct Opened: Encodable {
        let messageID: String
        let filenames, viewedFilenames: [String]
    }

    /// Delete keeps focus on the next staged file, then the previous one, then the field. Restores the files after.
    private static func removeStaged(_ names: [String], in surface: Surface, restore: () -> Bool) async throws {
        guard let window = surface.window else { throw Failure(reason: "Missing window") }
        var left = names
        func remove(_ index: Int, focusing expected: String?, viaMenu: Bool = false) async throws {
            let buttons = surface.files.closeButtons
            guard buttons.count == left.count, window.makeFirstResponder(buttons[index]) else {
                throw Failure(reason: "Staged file \(left[index]) has no focusable remove button")
            }
            if viaMenu {
                guard let menu = buttons[index].superview?.menu, let item = menu.item(withTitle: "Remove") else {
                    throw Failure(reason: "Missing attachment context action")
                }
                menu.performActionForItem(at: menu.index(of: item))
            } else {
                try chatKey(buttons[index], 51)
            }
            left.remove(at: index)
            let remaining = left
            try await wait("Remove \(names.count - left.count) staged files") { surface.files.filenames == remaining }
            let focused = window.firstResponder as? NSButton
            guard focused?.accessibilityLabel() == expected.map({ "Remove " + $0 })
                    && (expected != nil || window.firstResponder === surface.editor),
                focused == nil || surface.files.closeButtons.contains(where: { $0 === focused })
            else { throw Failure(reason: "Removing a staged file left focus on \(String(describing: window.firstResponder))") }
        }
        try await remove(2, focusing: names[3])
        try await remove(3, focusing: names[3], viaMenu: true)
        try await remove(2, focusing: names[1])
        try await remove(1, focusing: names[0])
        try await remove(0, focusing: nil)
        guard restore() else { throw Failure(reason: "Restaging files") }
        try await wait("Restage files in order") { surface.files.filenames == names && surface.client.draft.canSend }
    }

    static func attachments(_ surface: Surface, _ input: Data, output: URL, restoring: Bool) async throws
        -> any Encodable
    {
        let request = try JSONDecoder().decode(Files.self, from: input)
        if restoring {
            guard let id = request.messageID, let names = request.filenames, names.count == 5 else {
                throw Failure(reason: "Missing attachment names")
            }
            let row = try reveal(id, content: request.messageText, in: surface)
            let files = row.message.attachments
            guard files.map(\.filename) == names, files.map(\.image) == [true, true, false, false, false] else {
                throw Failure(reason: "Loaded different attachments")
            }
            let buttons = files.prefix(2).compactMap { surface.transcript.control(.init($0.id)) }
            try await wait("Load both thumbnail images") {
                buttons.count == 2
                    && buttons.allSatisfy {
                        $0.subviews.compactMap { $0 as? ImageTile }.first?.image != nil && !$0.visibleRect.isEmpty
                    }
            }
            guard buttons.map({ $0.accessibilityLabel() }) == names.prefix(2).map({ "Open " + $0 }) else {
                throw Failure(reason: "Incorrect accessible names or attachment order")
            }
            try capture(surface, to: output.appendingPathComponent("nova-thumbnails.png"))
            let size = surface.frame.size
            surface.setFrameSize(.init(width: 720, height: size.height))
            surface.refresh()
            let narrow = try reveal(id, content: request.messageText, in: surface)
            guard surface.transcript.view.visibleRect.contains(narrow.fullBounds) else {
                throw Failure(reason: "Wrapped bubble outside the transcript \(narrow.fullBounds) in \(surface.transcript.view.visibleRect)")
            }
            let tiles = files.compactMap { surface.transcript.control(.init($0.id)) }
            guard let window = surface.window, tiles.count == files.count, window.makeFirstResponder(tiles[0]),
                tiles[2].accessibilityLabel() == "Download " + names[2],
                tiles[2].accessibilityHelp() == "TXT · \(files[2].sizeBytes) B",
                tiles.allSatisfy({ $0.menu?.items.first?.title == "Download" }),
                let last = tiles.last, last.visibleRect.width < last.bounds.width
            else { throw Failure(reason: "Missing or unexpected overflow controls") }
            for index in tiles.indices.dropLast() {
                try chatKey(tiles[index], 124)
                guard window.firstResponder === tiles[index + 1] else {
                    throw Failure(reason: "Arrow focus failed")
                }
            }
            guard fullyVisible(last),
                tiles[0].visibleRect.width < tiles[0].bounds.width
            else { throw Failure(reason: "File visible rect \(last.visibleRect) of \(last.bounds)") }
            try capture(surface, to: output.appendingPathComponent("nova-strip-edge.png"))
            for tile in tiles.dropFirst().reversed() { try chatKey(tile, 123) }
            guard window.firstResponder === tiles[0], fullyVisible(tiles[0])
            else { throw Failure(reason: "Left arrow did not reveal the first image") }
            try hit(tiles[0], in: surface)
            let viewer = surface.viewer
            func current(_ name: String) async throws -> String {
                try await wait("Show \(name)") {
                    !viewer.isHidden && viewer.picture.image != nil && viewer.caption.stringValue.contains(name)
                }
                return viewer.picture.accessibilityLabel() ?? ""
            }
            let first = try await current(names[0])
            guard !viewer.previous.available && viewer.next.available else {
                throw Failure(reason: "First image controls")
            }
            func verifyZoom(_ value: CGFloat) throws {
                guard viewer.picture.enclosingScrollView?.magnification == value,
                    viewer.zoomLabel.stringValue == "\(Int(value * 100))%"
                else { throw Failure(reason: "Viewer zoom mismatch \(viewer.zoomLabel.stringValue)") }
            }
            try verifyZoom(1)
            try hit(viewer.zoomIn, in: surface)
            try verifyZoom(1.5)
            try hit(viewer.zoomOut, in: surface)
            try verifyZoom(1)
            try hit(viewer.zoomIn, in: surface)
            try hit(viewer.next, in: surface)
            let second = try await current(names[1])
            try verifyZoom(1)
            guard !viewer.next.available && viewer.previous.available,
                viewer.picture.frame.size == CGSize(width: 32, height: 32)
            else { throw Failure(reason: "Last image size or viewer navigation") }
            try capture(surface, to: output.appendingPathComponent("nova.png"))
            try chatKey(viewer.next, 123)
            _ = try await current(names[0])
            surface.setFrameSize(size)
            surface.refresh()
            try chatKey(viewer.next, 53)
            guard viewer.isHidden, let button = surface.transcript.control(.init(files[0].id)),
                button === tiles[0], window.firstResponder === button, fullyVisible(button)
            else {
                throw Failure(reason: "Escape did not restore the thumbnail")
            }
            return Opened(messageID: id, filenames: names, viewedFilenames: [first, second])
        }

        guard let paths = request.paths, paths.count == 5 else {
            throw Failure(reason: "Expected five fixture files")
        }
        let urls = paths.map { URL(fileURLWithPath: $0).resolvingSymlinksInPath() }
        guard urls.map(\.pathExtension) == ["png", "png", "txt", "txt", "txt"],
            urls.allSatisfy({ $0.deletingLastPathComponent().path == output.resolvingSymlinksInPath().path })
        else { throw Failure(reason: "Files must be fixtures inside this run") }
        let names = urls.map(\.lastPathComponent)
        try type(request.messageText, in: surface)
        let board = NSPasteboard.withUniqueName()
        defer { board.releaseGlobally() }
        guard board.writeObjects(urls as [NSURL]), surface.editor.readSelection(from: board, type: .fileURL) else {
            throw Failure(reason: "Rejecting a file paste")
        }
        try await wait("Stage files in order") {
            !surface.files.isHidden && surface.files.filenames == names && surface.client.draft.canSend
        }
        try capture(surface, to: output.appendingPathComponent("nova-staged.png"))
        try await removeStaged(names, in: surface) { surface.editor.readSelection(from: board, type: .fileURL) }
        try press("Send", in: surface)
        let transcript = surface.transcript
        guard let outgoing = transcript.rows.last, outgoing.message.content == request.messageText,
            outgoing.mine, outgoing.message.posted == nil,
            transcript.view.visibleRect.contains(outgoing.fullBounds),
            surface.client.messages?.contains(where: { $0.content == request.messageText }) == false
        else { throw Failure(reason: "Missing outgoing transcript row") }
        let pending = outgoing.message.attachments.map(\.filename)
        let tiles = outgoing.message.attachments.compactMap {
            transcript.control(.init($0.id)) as? AttachmentButton
        }
        guard pending == names, tiles.count == names.count,
            tiles.prefix(2).allSatisfy({ $0.tile.image != nil && $0.visibleRect.contains($0.bounds.insetBy(dx: 0.5, dy: 0.5)) }),
            tiles[2].accessibilityLabel() == names[2], let last = tiles.last,
            last.visibleRect.width > 0, last.visibleRect.width < last.bounds.width
        else {
            let evidence = tiles.map { "\($0.accessibilityLabel() ?? "?") \($0.visibleRect) image=\($0.tile.image != nil)" }
            throw Failure(reason: "Incomplete pending attachments \(pending), tiles \(evidence)")
        }
        for button in tiles {
            guard !button.isEnabled, button.bounds.size == CGSize(width: 176, height: 132),
                button.visibleRect.height == button.bounds.height
            else {
                throw Failure(
                    reason:
                        "Pending tile \(button.frame), visible \(button.visibleRect), loaded \(button.tile.image != nil), enabled \(button.isEnabled)"
                )
            }
        }
        try capture(surface, to: output.appendingPathComponent("nova-attachments-pending.png"))
        guard let strip = last.enclosingScrollView,
            let wheel = CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 2, wheel1: 0, wheel2: -1, wheel3: 0),
            let event = NSEvent(cgEvent: wheel)
        else { throw Failure(reason: "Missing attachment strip or scroll event") }
        strip.scrollWheel(with: event)
        let offset = strip.documentVisibleRect.minX
        guard offset > 0, last.visibleRect.contains(last.bounds.insetBy(dx: 0.5, dy: 0.5)) else {
            throw Failure(reason: "Pending strip scrolled to \(offset), last file visible \(last.visibleRect) of \(last.bounds)")
        }
        try await wait("Confirm the message and attachments") {
            !transcript.rows.contains(where: { $0.message.posted == nil })
                && surface.client.draft.attachments.isEmpty
                && visible(in: surface, matching: [request.messageText]).count == 1
        }
        guard let row = transcript.rows.first(where: { $0.message.content == request.messageText }),
            let posted = row.message.posted, posted.nonce == outgoing.message.nonce,
            posted.attachments.map(\.filename) == names,
            zip(posted.attachments.prefix(2), tiles).allSatisfy({ file, pending in
                (transcript.control(.init(file.id)) as? AttachmentButton)?.tile.image === pending.tile.image
            })
        else { throw Failure(reason: "Confirmation replaced the staged image or changed its order") }
        guard let id = posted.attachments.last?.id, let confirmed = transcript.control(.init(id)),
            let fresh = confirmed.enclosingScrollView
        else { throw Failure(reason: "Confirmation lost the last file") }
        let restored = fresh.documentVisibleRect.minX
        let scale = surface.window?.backingScaleFactor ?? 1
        guard (restored * scale).rounded() == (offset * scale).rounded(), fullyVisible(confirmed) else {
            throw Failure(reason: "Pending offset \(offset), confirmed \(fresh.documentVisibleRect), last file \(confirmed.visibleRect) of \(confirmed.bounds)")
        }
        try capture(surface, to: output.appendingPathComponent("nova-attachments-confirmed.png"))
        return Delivered(messageID: posted.id, pendingFilenames: pending, attachments: posted.attachments,
                         pendingOffset: offset, confirmedOffset: restored)
    }

    // An AppKit clip can end at a fractional point after a row rebuild. Compare
    // all four edges at the display’s actual resolution and report the raw offsets.
    private static func fullyVisible(_ tile: NSView) -> Bool {
        tile.backingAlignedRect(tile.visibleRect, options: .alignAllEdgesNearest)
            == tile.backingAlignedRect(tile.bounds, options: .alignAllEdgesNearest)
    }
}
