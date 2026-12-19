import AppKit
import HausKit

extension Parity {
    private struct HistoryRequest: Decodable {
        let anchorID, olderID, incoming, following, duringPicker, outgoing, selectedText, code, link: String
    }

    private struct HistoryObservation: Encodable {
        let anchorID, olderID, messageID, selectedText, copiedText: String
        let displacement: CGFloat
        let composerGrowth: CGFloat
    }

    static func history(_ surface: Surface, _ input: Data, output: URL) async throws -> any Encodable {
        let request = try JSONDecoder().decode(HistoryRequest.self, from: input)
        let transcript = surface.transcript
        let view = transcript.view
        let client = surface.client
        let clipboard = NSPasteboard.withUniqueName()
        view.clipboard = { clipboard }
        defer {
            view.clipboard = { .general }
            clipboard.releaseGlobally()
        }
        let anchor = try historyRow(request.anchorID, in: surface)
        guard transcript.rows.allSatisfy({ $0.message.id != request.olderID }),
            !view.visibleRect.intersects(anchor.fullBounds), let storage = view.textStorage
        else { throw Failure(reason: "Expected the newest page before scrolling") }

        // Use the native scroll command, then observe the row before the
        // Server can answer the beforeSequence request on the main actor.
        view.scrollToBeginningOfDocument(nil)
        let before = anchor.box.minY - view.visibleRect.minY
        let selected = (view.string as NSString).range(of: request.selectedText, range: anchor.range)
        let code = (view.string as NSString).range(of: request.code, range: anchor.range)
        let label = (view.string as NSString).range(of: "Guide", range: anchor.range)
        let body = (view.string as NSString).substring(with: anchor.range)
        let header = code.location == NSNotFound ? "" : (view.string as NSString).substring(
            with: (view.string as NSString).paragraphRange(for: NSRange(location: code.location - 1, length: 0)))
        guard selected.location != NSNotFound, code.location != NSNotFound, label.location != NSNotFound,
            header == "SWIFT\n",
            body.contains("•\u{00a0}"), body.contains("3.\u{00a0}"),
            let block = anchor.code.first, block.numbers.count == 2,
            block.numbers.allSatisfy({ block.box.contains($0) }),
            storage.attribute(.fencedCode, at: code.location, effectiveRange: nil) as? String == request.code,
            (storage.attribute(.link, at: label.location, effectiveRange: nil) as? URL)?.absoluteString == request.link,
            view.visibleRect.intersects(anchor.box)
        else { throw Failure(reason: "Rich content or visible selection target missing") }

        guard surface.window?.makeFirstResponder(view) == true else { throw Failure(reason: "Messages cannot focus") }
        view.setSelectedRange(selected)
        try capture(surface, to: output.appendingPathComponent("nova-before-prepend.png"))
        try await wait("Read earlier history from the Server") {
            !client.isReading && transcript.rows.contains { $0.message.id == request.olderID }
        }
        let after = try historyRow(request.anchorID, in: surface)
        let displacement = after.box.minY - view.visibleRect.minY - before
        guard abs(displacement) <= 1, view.visibleRect.intersects(after.box) else {
            throw Failure(reason: "Older page moved the anchor by \(displacement) points from \(before) at scroll \(view.visibleRect.minY)")
        }
        NSApp.sendAction(#selector(NSText.copy(_:)), to: view, from: nil)
        guard let copiedText = clipboard.string(forType: .string), copiedText == request.selectedText else {
            throw Failure(reason: "Copy after older read returned \(clipboard.string(forType: .string) ?? "nothing") from \(view.selectedRange())")
        }

        guard !transcript.latest.isHidden, transcript.latest.accessibilityLabel() == "Jump to latest message" else {
            throw Failure(reason: "Missing jump control while reading the loaded page")
        }
        try capture(surface, to: output.appendingPathComponent("nova-history.png"))
        let readingTop = view.visibleRect.minY
        guard let copyCode = transcript.control(.init("code/\(request.anchorID)/0")),
            copyCode.accessibilityLabel() == "Copy code"
        else { throw Failure(reason: "No accessible code copy button") }
        let original = surface.frame.size
        let selection = view.selectedRange()
        for width in [CGFloat(720), original.width] {
            let previousWidth = view.bounds.width
            surface.setFrameSize(CGSize(width: width, height: original.height))
            if surface.scene.size != surface.bounds.size { surface.refresh() }
            let reflowed = try historyRow(request.anchorID, in: surface)
            guard view.bounds.width != previousWidth, view.selectedRange() == selection,
                let panel = reflowed.code.first,
                copyCode.superview === view, panel.box.contains(copyCode.frame),
                abs(reflowed.box.minY - view.visibleRect.minY - before) <= 1
            else { throw Failure(reason: "Resize lost the selection, reading position or Copy code button") }
        }
        view.scroll(CGPoint(x: 0, y: max(0, copyCode.frame.midY - view.visibleRect.height / 2)))
        try hit(copyCode, in: surface)
        guard clipboard.string(forType: .string) == request.code else {
            throw Failure(reason: "The code copy button changed the source")
        }
        // Copied shows on the shared Kit face; a repeat press copies again and stays Copied.
        guard let face = (copyCode as? CopyCodeButton)?.face, face.copied, copyCode.toolTip == "Copied",
            copyCode.accessibilityLabel() == "Copy code", view.selectedRange() == selection
        else { throw Failure(reason: "Copy code showed no Copied feedback or moved the selection") }
        try capture(surface, to: output.appendingPathComponent("nova-code-copied.png"))
        clipboard.clearContents()
        try hit(copyCode, in: surface)
        guard face.copied, clipboard.string(forType: .string) == request.code else {
            throw Failure(reason: "A repeat Copy code press lost its feedback or the source")
        }
        view.scroll(CGPoint(x: 0, y: readingTop))
        // A chat behind another destination must reopen at the same message,
        // even after loading an older page and changing the window width.
        try await leaveAndReturn(surface)
        let restored = try historyRow(request.anchorID, in: surface)
        guard abs(restored.box.minY - view.visibleRect.minY - before) <= 1 else {
            throw Failure(reason: "Back lost the reading position")
        }
        try Data().write(to: output.appendingPathComponent("nova-history-reading"))
        try await wait("Offer the newer page while browsing history") {
            client.isBrowsingHistory && !transcript.latest.isHidden
        }
        let current = try historyRow(request.anchorID, in: surface)
        guard abs(current.box.minY - view.visibleRect.minY - before) <= 1,
            !transcript.rows.contains(where: {
                $0.message.content == request.incoming && view.visibleRect.intersects($0.fullBounds)
            })
        else { throw Failure(reason: "Live message displaced the history reader") }

        let oldHeight = surface.editorScroll.frame.height
        try type(request.outgoing, in: surface)
        let composerGrowth = surface.editorScroll.frame.height - oldHeight
        let resized = try historyRow(request.anchorID, in: surface)
        guard composerGrowth >= 12,
            abs(resized.box.minY - view.visibleRect.minY - before) <= 1
        else { throw Failure(reason: "Growing the composer moved the history reader or failed to resize") }
        try chatKey(surface.editor, 36)
        try await wait("Sending returns to the latest page") {
            !client.draft.sending && transcript.rows.contains { $0.message.content == request.incoming }
                && transcript.rows.last?.message.posted?.content == request.outgoing
                && historyEnd(in: surface)
        }
        guard let messageID = transcript.rows.last?.message.id else { throw Failure(reason: "Missing send") }
        try await leaveAndReturn(surface)
        guard transcript.followsIncoming, abs(view.bounds.maxY - view.visibleRect.maxY) <= 1 else {
            throw Failure(reason: "Back left the bottom text inset outside the viewport")
        }
        try Data().write(to: output.appendingPathComponent("nova-history-following"))
        try await wait("Follow an incoming message at the bottom") {
            visible(in: surface, matching: [request.following]).count == 1 && historyEnd(in: surface) && transcript.latest.isHidden
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        guard let row = transcript.rows.last else { throw Failure(reason: "Missing picker anchor") }
        try await exerciseMessageScroll(row, in: surface, output: output)
        try expose(row, in: surface, context: true)
        try messageAction("Add reaction", in: surface)
        let pickerTop = view.visibleRect.minY
        let focus = surface.window?.firstResponder
        try Data().write(to: output.appendingPathComponent("nova-history-picker"))
        try await wait("Receive a message while choosing a reaction") {
            !client.isReading && client.isBrowsingHistory && !transcript.latest.isHidden
        }
        guard surface.actions.modal, surface.actions.mode == .picker, surface.actions.ownsFocus,
            surface.window?.firstResponder === focus, surface.actions.messageID == row.message.id,
            !transcript.scroll.isFollowing, abs(view.visibleRect.minY - pickerTop) <= 1 else {
            throw Failure(reason: "Incoming message moved the reaction picker or its keyboard focus")
        }
        try capture(surface, to: output.appendingPathComponent("nova-history-picker.png"))
        surface.actions.close()
        try hit(transcript.latest, in: surface)
        try await wait("Reach the message that arrived while the picker was open") {
            visible(in: surface, matching: [request.duringPicker]).count == 1 && historyEnd(in: surface)
        }
        return HistoryObservation(anchorID: request.anchorID, olderID: request.olderID,
                                  messageID: messageID, selectedText: request.selectedText,
                                  copiedText: copiedText, displacement: displacement, composerGrowth: composerGrowth)
    }

    private static func leaveAndReturn(_ surface: Surface) async throws {
        let chat = surface.client.chatID
        surface.navigate(.go(.home))
        guard surface.transcript.scroll.isHidden else { throw Failure(reason: "Home still displays the conversation") }
        surface.navigate(.back)
        try await wait("Restore the conversation after Back") {
            surface.client.chatID == chat && !surface.client.isReading && !surface.transcript.scroll.isHidden
        }
    }

    private static func exerciseMessageScroll(_ row: MessageRow, in surface: Surface, output: URL) async throws {
        let chat = surface.transcript
        let view = chat.view
        let end = view.visibleRect.minY
        view.scroll(CGPoint(x: 0, y: end - 8))
        guard chat.followsIncoming, chat.latest.isHidden else { throw Failure(reason: "Lost the 8 pt end tolerance") }
        view.scroll(CGPoint(x: 0, y: end - 12))
        guard !chat.followsIncoming, !chat.latest.isHidden else { throw Failure(reason: "Still following above the edge") }
        try hit(chat.latest, in: surface)
        try expose(row, in: surface, context: false)
        guard let button = surface.actions.buttons.first, let wheel = CGEvent(
            scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: 100, wheel2: 0, wheel3: 0
        ).flatMap({ NSEvent(cgEvent: $0) }) else { throw Failure(reason: "Missing action or wheel event") }
        let center = CGPoint(x: button.bounds.midX, y: button.bounds.midY)
        guard surface.hitTest(button.convert(center, to: surface.superview)) === button else {
            throw Failure(reason: "The hover bar is visible but unreachable")
        }
        try capture(surface, to: output.appendingPathComponent("nova-hover.png"))
        chat.scroll.scrollWheel(with: wheel)
        try await wait("Wheel scroll releases the hover target") {
            surface.actions.isHidden && !chat.latest.isHidden && !chat.followsIncoming && view.visibleRect.minY < end - 30
        }
        try capture(surface, to: output.appendingPathComponent("nova-scrolled.png"))
        try hit(chat.latest, in: surface)
        guard abs(view.visibleRect.minY - end) <= 1 else { throw Failure(reason: "Jump stopped short of the end") }
    }

    private static func historyRow(_ id: String, in surface: Surface) throws -> MessageRow {
        guard let row = surface.transcript.rows.first(where: { $0.message.id == id }) else {
            throw Failure(reason: "History message \(id) is missing")
        }
        return row
    }

    private static func historyEnd(in surface: Surface) -> Bool {
        let view = surface.transcript.view
        return view.bounds.maxY - view.visibleRect.maxY <= view.textContainerInset.height
    }
}
