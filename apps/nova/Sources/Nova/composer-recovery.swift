import AppKit
import HausKit
import HausModels

extension Parity {
    private struct ComposerRecovery: Decodable {
        struct Reference: Decodable { let query, target: String }
        let chatID, project, prefix, query, target, humanContent, content, newerDraft, file: String
        let reference: Reference
    }

    private struct RecoveredSend: Encodable {
        let content, messageID, nonce, filename, newerDraft: String
        let skillRoundTrip: Bool
    }

    static func composerRecovery(_ surface: Surface, _ data: Data, output: URL) async throws -> any Encodable {
        let request = try JSONDecoder().decode(ComposerRecovery.self, from: data)
        try verifySkillReferenceRoundTrip()
        let file = URL(fileURLWithPath: request.file).resolvingSymlinksInPath()
        guard file.pathExtension == "txt", file.deletingLastPathComponent().path == output.resolvingSymlinksInPath().path else {
            throw Failure(reason: "Recovery attachment must be a text fixture inside the test run")
        }
        let client = surface.client
        let project = "#" + request.project
        try await wait("Find the recovery Project") { surface.buttons.contains { $0.title == project } }
        try press(project, in: surface)
        try await wait("Open the recovery Project") { client.chatID == request.chatID && client.messages != nil }

        let editor = surface.editor
        try type(request.prefix + " " + request.query, in: surface)
        try await wait("Show the seeded human in the mention picker") {
            surface.mentions.isOpen && surface.mentions.selectedOption?.id == request.target
        }
        try capture(surface, to: output.appendingPathComponent("nova-recovery-mention.png"))
        try chatKey(editor, 53)
        guard !surface.mentions.isOpen, surface.window?.firstResponder === editor,
            editor.string == request.prefix + " " + request.query else {
            throw Failure(reason: "Escape changed focus or text while dismissing the mention suggestions")
        }
        editor.moveLeft(nil)
        editor.moveRight(nil)
        try await wait("Reopen the picker after a caret change") {
            surface.mentions.isOpen && surface.mentions.selectedOption?.id == request.target
        }
        // The offscreen driver sends several keys during a single AppKit event.
        editor.breakUndoCoalescing()
        editor.undoManager?.removeAllActions()
        try chatKey(editor, 48)
        guard !surface.mentions.isOpen, surface.window?.firstResponder === editor,
            client.draft.text == request.humanContent + " ", editor.selectedRange().location == editor.string.utf16.count
        else { throw Failure(reason: "Tab did not insert the selected human at the caret") }
        try verifyMentionEditing(surface, request: request)
        editor.insertText(request.reference.query, replacementRange: editor.selectedRange())
        try await wait("Show the real Project reference in the picker") {
            surface.mentions.isOpen && surface.mentions.selectedOption?.id == request.reference.target
        }
        try chatKey(editor, 48)
        guard !surface.mentions.isOpen, surface.window?.firstResponder === editor,
            client.draft.text == request.content + " " else {
            throw Failure(reason: "The Project selection did not serialize as a chat reference")
        }

        surface.manualComposerMotion = true
        defer { surface.manualComposerMotion = false }
        let board = NSPasteboard.withUniqueName()
        defer { board.releaseGlobally() }
        guard board.writeObjects([file as NSURL]), editor.readSelection(from: board, type: .fileURL) else {
            throw Failure(reason: "The composer did not accept the test attachment")
        }
        let filename = file.lastPathComponent
        try await wait("Stage the mentioned message's attachment") {
            surface.files.filenames == [filename] && client.draft.canSend
        }

        surface.advanceComposer(by: 0.06)
        guard surface.renderer.composer.active, !surface.files.isHidden,
            surface.files.frame.height < 60, surface.files.frame.maxY <= surface.editorScroll.frame.minY else {
            throw Failure(reason: "The file strip jumped or overlapped the moving caption")
        }
        try capture(surface, to: output.appendingPathComponent("nova-file-opening.png"))
        surface.advanceComposer(by: ComposerMotion.duration)
        guard let shell = surface.scene.items.first(where: { $0.type == .composer }),
            shell.bounds.height == 192.25, surface.files.frame.height == 60,
            surface.editorScroll.frame.minY - shell.bounds.minY == 83 else {
            throw Failure(reason: "Staged file did not leave space for the caption and toolbar")
        }
        try capture(surface, to: output.appendingPathComponent("nova-recovery-attached.png"))
        try verifyFileCaption(surface, output: output)
        surface.manualComposerMotion = false
        guard client.draft.text == request.content + " " else { throw Failure(reason: "Editing the caption changed a reference") }
        try chatKey(editor, 36)
        guard let attempted = client.pendingSends.last, editor.string.isEmpty,
            surface.transcript.rows.contains(where: { row in
                row.message.posted == nil && row.message.nonce == attempted.nonce &&
                    row.message.attachments.map(\.filename) == [filename]
            })
        else { throw Failure(reason: "The attempted mention and attachment did not become a pending message") }
        try type(request.newerDraft, in: surface)
        try attempted.nonce.write(to: output.appendingPathComponent("nova-recovery-pending"), atomically: true, encoding: .utf8)

        try await wait("Queue the failed mention while keeping the newer text") { client.failedSends.first?.id == attempted.nonce }
        guard let failed = client.failedSends.first, failed.error != nil, failed.text == request.content + " ",
            failed.attachments.map(\.filename) == [filename], editor.string == request.newerDraft,
            !surface.transcript.rows.contains(where: { $0.message.nonce == attempted.nonce })
        else { throw Failure(reason: "Failure lost the attachment, mention, or draft, or left a pending row") }
        try capture(surface, to: output.appendingPathComponent("nova-recovery-failed.png"))

        let dismiss = try target("Dismiss failed message", in: surface)
        guard let previous = dismiss.identifier, surface.window?.makeFirstResponder(dismiss) == true else {
            throw Failure(reason: "The failed message could not receive keyboard focus")
        }
        try press("Restore failed message", in: surface)
        let replacement = try target("Dismiss saved draft", in: surface)
        guard let parked = client.failedSends.first, parked.error == nil, parked.text == request.newerDraft,
            replacement.identifier != previous,
            client.draft.text == request.content + " ", surface.mentions.markdown(from: editor) == client.draft.text,
            client.draft.attachments.map(\.filename) == [filename], surface.window?.firstResponder === editor
        else { throw Failure(reason: "Restore did not bring back the mention and attachment while saving the newer draft") }
        try chatKey(editor, 36)
        guard client.pendingSends.last?.nonce == attempted.nonce else {
            throw Failure(reason: "Restoring and sending changed the original nonce")
        }
        try await wait("Confirm the retried message") {
            !client.draft.sending && client.messages?.contains(where: { $0.nonce == attempted.nonce }) == true
        }
        let confirmed = client.messages?.filter { $0.nonce == attempted.nonce } ?? []
        guard confirmed.count == 1, let message = confirmed.first, message.content == request.content,
            message.attachments.map(\.filename) == [filename], client.failedSends.first?.id == parked.id
        else { throw Failure(reason: "Retry did not confirm exactly one message and leave the parked draft available") }
        try press("Restore saved draft", in: surface)
        guard client.failedSends.isEmpty, client.draft.attachments.isEmpty, client.draft.sendError == nil,
            editor.string == request.newerDraft, surface.window?.firstResponder === editor
        else { throw Failure(reason: "The parked text could not return to a clean composer") }
        try capture(surface, to: output.appendingPathComponent("nova-recovery-restored.png"))
        try await verifyRecoveredProjectLink(surface, message: message, target: request.reference.target,
                                             label: request.reference.query, draft: request.newerDraft)
        return RecoveredSend(content: message.content, messageID: message.id, nonce: attempted.nonce,
                             filename: filename, newerDraft: editor.string, skillRoundTrip: true)
    }

    private static func verifyFileCaption(_ surface: Surface, output: URL) throws {
        let editor = surface.editor
        let end = editor.selectedRange()
        let size = surface.bounds.size
        surface.setFrameSize(.init(width: 720, height: 500))
        surface.refresh()
        let more = String(repeating: "\nAn overflowing line", count: 28)
        editor.insertText(more, replacementRange: end)
        surface.advanceComposer(by: 0.045)
        guard surface.files.alphaValue == 1, surface.files.frame.height == 60 else {
            throw Failure(reason: "Editing a long caption hid the existing file")
        }
        surface.advanceComposer(by: ComposerMotion.duration)
        editor.scrollRangeToVisible(editor.selectedRange())
        guard editor.visibleRect.minY > 0, surface.transcript.scroll.frame.height >= 80,
            surface.files.frame.maxY < surface.editorScroll.frame.minY else {
            throw Failure(reason: "A long caption pushed the conversation or attachment out of the minimum window")
        }
        try capture(surface, to: output.appendingPathComponent("nova-long-caption.png"))
        editor.insertText("", replacementRange: NSRange(location: end.location, length: more.utf16.count))
        surface.setFrameSize(size)
        surface.refresh()
    }

    private static func verifySkillReferenceRoundTrip() throws {
        let editor = KitEditor(frame: .zero)
        editor.configure()
        let avatars = ComposerMentionAvatars()
        let value = "Use $review-notes"
        let fixture = Data(#"{"id":"skill://review-notes","insertText":"review-notes","kind":"skill","label":"review-notes","projection":"skill-activation","sourceLabel":"Skills"}"#.utf8)
        let option = try JSONDecoder().decode(MentionOption.self, from: fixture)
        editor.string = value
        editor.setSelectedRange(NSRange(location: value.utf16.count, length: 0))
        guard let query = ComposerMentionQuery(in: editor), query.trigger == .skill, query.matches(option),
            let storage = editor.textStorage else { throw Failure(reason: "A Skill option did not match the $ query") }
        let chip = ComposerMentionText.insertion(option, replacing: query.range, in: editor, avatars: avatars)
        storage.replaceCharacters(in: query.range, with: chip)
        let wire = "Use [$review-notes](skill://review-notes) "
        guard ComposerMentionText.markdown(from: editor) == wire,
            ComposerMentionText.preview(wire) == value + " " else {
            throw Failure(reason: "The Skill chip did not serialize as a skill reference")
        }
        ComposerMentionText.restore(wire, in: editor, resetHistory: true, avatars: avatars)
        guard ComposerMentionText.markdown(from: editor) == wire,
            ComposerMentionText.run(at: query.range.location, in: storage) != nil else {
            throw Failure(reason: "The stored Skill link did not restore as an atomic chip")
        }
    }

    private static func verifyMentionEditing(_ surface: Surface, request: ComposerRecovery) throws {
        let editor = surface.editor
        let wire = request.humanContent + " "
        let text = editor.string as NSString
        let avatar = text.range(of: "\u{FFFC}")
        guard avatar.location != NSNotFound, let storage = editor.textStorage,
            storage.attribute(.attachment, at: avatar.location, effectiveRange: nil) is NSTextAttachment,
            let chip = ComposerMentionText.run(at: avatar.location, in: storage), let undo = editor.undoManager
        else { throw Failure(reason: "The inserted human did not include an inline avatar") }

        let tail = editor.selectedRange()
        editor.moveLeft(nil)
        editor.moveLeftAndModifySelection(nil)
        guard editor.selectedRange() == chip else { throw Failure(reason: "Selection split an inline mention") }
        editor.setSelectedRange(tail)

        undo.undo()
        guard surface.mentions.markdown(from: editor) == request.prefix + " " + request.query else {
            throw Failure(reason: "Undo did not restore the typed mention query")
        }
        undo.redo()
        guard surface.mentions.markdown(from: editor) == wire else {
            throw Failure(reason: "Redo lost the selected mention target")
        }

        editor.deleteBackward(nil)
        guard surface.mentions.markdown(from: editor) == request.prefix + " " else {
            throw Failure(reason: "Backspace did not remove the complete mention and its trailing space")
        }
        undo.undo()
        guard surface.mentions.markdown(from: editor) == wire else {
            throw Failure(reason: "Undo after Backspace lost the inline mention")
        }
        editor.setSelectedRange(NSRange(location: chip.location, length: 0))
        editor.deleteForward(nil)
        guard surface.mentions.markdown(from: editor) == request.prefix + "  " else {
            throw Failure(reason: "Forward Delete did not remove the complete mention")
        }
        undo.undo()
        guard surface.mentions.markdown(from: editor) == wire else {
            throw Failure(reason: "Undo after Delete lost the inline mention")
        }
        editor.setSelectedRange(tail)
    }
}
