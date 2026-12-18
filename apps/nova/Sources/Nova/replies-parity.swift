import AppKit
import HausKit

extension Parity {
    private struct Reply: Decodable {
        let parentID, parentText, replyText: String
        let replyID, otherReplyID, otherReplyText: String?
        let linkID, linkLabel, linkURL: String?
    }

    private struct ReplyReceipt: Encodable {
        let messageID, parentID: String
        var parentInitiallyAbsent: Bool?
        var parentVisible: Bool?
        var selectionPreserved: Bool?
        var keyboardReply: Bool?
        var copiedLink: String?
        var cancelRadius: Float?
        var cancelRound: Bool?
    }

    static func replies(_ surface: Surface, _ input: Data, output: URL, restoring: Bool) async throws -> any Encodable {
        let request = try JSONDecoder().decode(Reply.self, from: input)
        let transcript = surface.transcript
        let client = surface.client
        if restoring {
            guard let id = request.replyID, let other = request.otherReplyID,
                let text = request.otherReplyText,
                !transcript.rows.contains(where: { $0.message.id == request.parentID })
            else { throw Failure(reason: "The parent should be outside the loaded page") }
            for (messageID, replyText) in [(other, text), (id, request.replyText)] {
                let row = try reveal(messageID, content: replyText, in: surface)
                guard row.message.posted?.reply?.parentMessageID == request.parentID,
                    row.message.posted?.reply?.parent.content == request.parentText,
                    quote(surface, row, request.parentID)?.title == request.parentText
                else { throw Failure(reason: "Missing parent excerpt on reload") }
            }
            let row = try reveal(id, content: request.replyText, in: surface)
            guard let button = quote(surface, row, request.parentID) else {
                throw Failure(reason: "Missing jump button")
            }
            try capture(surface, to: output.appendingPathComponent("nova-quote.png"))
            try hit(button, in: surface)
            try await wait("Show the original message from an older page") {
                client.isBrowsingHistory && !client.isReading &&
                visible(in: surface, matching: [request.parentText]).map(\.id) == [request.parentID]
            }
            try capture(surface, to: output.appendingPathComponent("nova.png"))
            guard let edge = transcript.rows.last, let edgeID = edge.message.id else {
                throw Failure(reason: "Missing newer page boundary")
            }
            let view = transcript.view
            view.scrollToEndOfDocument(nil)
            let offset = edge.box.minY - view.visibleRect.minY
            try await wait("Read forward from the quoted page") {
                !client.isReading && transcript.rows.last?.message.id != edgeID
            }
            guard let anchor = transcript.rows.first(where: { $0.message.id == edgeID }),
                abs(anchor.box.minY - view.visibleRect.minY - offset) <= 1,
                view.visibleRect.intersects(anchor.box), !transcript.scroll.isFollowing else {
                throw Failure(reason: "Reading forward skipped the first new messages")
            }
            try hit(transcript.latest, in: surface)
            try await wait("Return to the latest page") {
                !client.isBrowsingHistory && !client.isReading &&
                transcript.latest.isHidden && view.visibleRect.maxY >= view.bounds.maxY - 1
            }
            return ReplyReceipt(messageID: id, parentID: request.parentID, parentInitiallyAbsent: true, parentVisible: true)
        }

        guard let linkID = request.linkID, let linkLabel = request.linkLabel, let linkURL = request.linkURL else {
            throw Failure(reason: "Copy link fixture is missing")
        }
        let link = try reveal(linkID, content: linkLabel, in: surface)
        try verifyLinkCopy(link, url: linkURL, in: surface)
        let row = try reveal(request.parentID, content: request.parentText, in: surface)
        try verifyMessageCopy(row, text: request.parentText, in: surface)
        try expose(row, in: surface, context: false)
        let board = isolatedClipboard(for: surface.actions)
        defer { board.close() }
        guard let copy = surface.actions.buttons.first(where: { $0.title == "Copy" }),
            surface.window?.makeFirstResponder(copy) == true else { throw Failure(reason: "Copy focus") }
        try chatKey(copy, 36)
        guard surface.actions.copyButton.copied, surface.window?.firstResponder === copy,
            board.pasteboard.string(forType: .string) == request.parentText else {
            throw Failure(reason: "Hover Copy changed focus or missed the parent")
        }
        try capture(surface, to: output.appendingPathComponent("nova-copied.png"))
        guard let replyControl = surface.actions.buttons.first(where: { $0.title == "Reply" }),
            surface.window?.makeFirstResponder(replyControl) == true else {
            throw Failure(reason: "Hover Reply did not accept keyboard focus")
        }
        surface.manualComposerMotion = true
        defer { surface.manualComposerMotion = false }
        let originalHeight = surface.messageFrame?.height ?? 0
        try chatKey(replyControl, 36)
        guard client.draft.replyTarget?.id == request.parentID, surface.window?.firstResponder === surface.editor else {
            throw Failure(reason: "Reply must focus the composer")
        }
        guard surface.renderer.composer.active, surface.messageFrame?.height == originalHeight else {
            throw Failure(reason: "Reply opened without animating from the resting transcript")
        }
        surface.advanceComposer(by: 0.04)
        let opening = surface.messageFrame?.height ?? 0
        try capture(surface, to: output.appendingPathComponent("nova-reply-opening.png"))
        surface.advanceComposer(by: 0.3)
        guard let resting = surface.messageFrame?.height, resting < opening, opening < originalHeight,
            let cancel = surface.buttons.first(where: { $0.title == "Cancel reply" && $0.frame.height == 30 }) else {
            throw Failure(reason: "Reply header or cancel control lost during expansion")
        }
        let cancelControl = surface.scene.controls[cancel.tag]
        try type(request.replyText, in: surface)
        try press("#product", in: surface)
        guard client.draft.replyTarget == nil, surface.editor.string.isEmpty else {
            throw Failure(reason: "Reply leaked to another channel")
        }
        try press("#all", in: surface)
        try await wait("Return to the reply draft") {
            !client.isReading && client.draft.replyTarget?.id == request.parentID && surface.editor.string == request.replyText
        }
        try capture(surface, to: output.appendingPathComponent("nova-reply-draft.png"))
        let selection = surface.editor.selectedRange()
        try chatKey(surface.editor, 53)
        surface.advanceComposer(by: 0.05)
        guard surface.renderer.composer.active, surface.window?.firstResponder === surface.editor,
            surface.editor.selectedRange() == selection, client.draft.replyTarget == nil,
            surface.editor.string == request.replyText else {
            throw Failure(reason: "Cancel reply lost the newer draft")
        }
        surface.advanceComposer(by: 0.3)
        surface.manualComposerMotion = false
        let original = try reveal(request.parentID, content: request.parentText, in: surface)
        try expose(original, in: surface, context: true)
        try messageAction("Reply", in: surface)
        try chatKey(surface.editor, 36)
        try await wait("New reply with Server-provided parent") {
            !client.draft.sending && transcript.rows.contains {
                $0.message.content == request.replyText && $0.message.posted?.reply?.parentMessageID == request.parentID
            }
        }
        guard let reply = transcript.rows.first(where: { $0.message.content == request.replyText }),
            let replyID = reply.message.id, client.draft.replyTarget == nil, client.draft.text.isEmpty,
            let excerpt = quote(surface, reply, request.parentID), excerpt.title == request.parentText,
            !excerpt.visibleRect.isEmpty, visible(in: surface, matching: [request.replyText]).count == 1
        else { throw Failure(reason: "Sent reply missing or composer still occupied") }
        try capture(surface, to: output.appendingPathComponent("nova-reply-send.png"))
        return ReplyReceipt(messageID: replyID, parentID: request.parentID, selectionPreserved: true,
            keyboardReply: true, copiedLink: linkURL, cancelRadius: cancelControl.radius, cancelRound: cancelControl.curve == 1)
    }

    private static func verifyMessageCopy(_ row: MessageRow, text: String, in surface: Surface) throws {
        let view = surface.transcript.view
        guard let window = surface.window, window.makeFirstResponder(view) else {
            throw Failure(reason: "Could not focus transcript text")
        }
        let selection = NSRange(location: row.range.location, length: 5)
        view.setSelectedRange(selection)
        let actions = surface.actions
        let board = isolatedClipboard(for: actions)
        let previousClipboard = view.clipboard
        view.clipboard = { board.pasteboard }
        defer {
            view.clipboard = previousClipboard
            board.close()
            view.setSelectedRange(.init(location: selection.location, length: 0))
        }
        let copied = NSApp.sendAction(#selector(NSText.copy(_:)), to: view, from: nil)
        let copiedText = board.pasteboard.string(forType: .string)
        guard copied, copiedText == String(text.prefix(5)), view.selectedRange() == selection else {
            throw Failure(reason: "Copy selection did not preserve the range or export its text (dispatched: \(copied), selected: \(view.selectedRange()), copied: \(copiedText.debugDescription))")
        }
        try chatKey(view, 109, flags: .shift)
        guard actions.modal, actions.messageID == row.message.id,
            let focused = window.firstResponder as? NSButton else {
            throw Failure(reason: "Shift+F10 did not open the selected message’s actions")
        }
        try chatKey(focused, 53)
        guard actions.isHidden, window.firstResponder === view, view.selectedRange() == selection else {
            throw Failure(reason: "Escape lost the transcript text selection")
        }
        try chatKey(view, 36, flags: .control)
        try messageAction("Copy message", in: surface)
        guard board.pasteboard.string(forType: .string) == text, window.firstResponder === view, view.selectedRange() == selection else {
            throw Failure(reason: "Copy message must copy the whole body and restore selection")
        }
    }

    private static func verifyLinkCopy(_ row: MessageRow, url: String, in surface: Surface) throws {
        let view = surface.transcript.view
        guard let window = view.window else { throw Failure(reason: "Missing transcript window") }
        let screen = view.firstRect(forCharacterRange: row.range, actualRange: nil)
        let rect = window.convertFromScreen(screen)
        let point = CGPoint(x: rect.midX, y: rect.midY)
        guard view.visibleRect.contains(view.convert(point, from: nil)),
            let click = NSEvent.mouseEvent(with: .rightMouseDown, location: point, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1) else {
            throw Failure(reason: "Could not right-click the rendered link")
        }
        let board = isolatedClipboard(for: surface.actions)
        defer { board.close() }
        view.rightMouseDown(with: click)
        try messageAction("Copy link", in: surface)
        guard board.pasteboard.string(forType: .string) == url else {
            throw Failure(reason: "Copy link did not copy the link destination")
        }
        let open = surface.transcript.openLink
        let previous = window.firstResponder
        defer {
            surface.transcript.openLink = open
            window.makeFirstResponder(previous)
        }
        var opened: [String] = []
        surface.transcript.openLink = { opened.append($0.absoluteString) }
        window.makeFirstResponder(view)
        view.setSelectedRange(NSRange(location: row.range.location, length: 0))
        try chatKey(view, 36)
        guard opened == [url] else { throw Failure(reason: "Return did not open the copied link exactly once") }
    }

    private static func isolatedClipboard(for actions: MessageActions) -> (pasteboard: NSPasteboard, close: () -> Void) {
        let board = NSPasteboard(name: .init("Haus Nova parity " + UUID().uuidString))
        let clipboard = actions.clipboard
        actions.clipboard = { board }
        return (board, {
            actions.clipboard = clipboard
            board.releaseGlobally()
        })
    }

    private static func quote(_ surface: Surface, _ row: MessageRow, _ id: String) -> NSButton? {
        surface.transcript.rowDecorations.lazy.compactMap(\.quote).first {
            row.message.quote?.id == id && $0.identifier?.rawValue == "quote/" + (row.message.id ?? row.message.nonce) && abs($0.frame.maxY - row.box.minY) < 1 && !$0.visibleRect.isEmpty
        }
    }
}
