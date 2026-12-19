import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct DecisionRequest: Decodable {
        let decisionID, messageID, question, option: String
        let optionIndex, recommendedIndex: Int
        let options: [String]
    }

    struct DecisionReport: Encodable {
        let decisionID, replyID, parentID, entryLabel, dialogLabel: String
        let optionLabels: [String]
        let openBefore, openAfter, visibleReplies: Int
        let keyboardOpened, keyLoopContained, escapeRestoredFocus, focusAfterAnswer: Bool
        let focusedEntryLabel: String
        let quoted: Bool
        let quoteTitle, quoteLabel: String
        let inlineLabel: String
        let inlineEscapeRestoredFocus, inlineGoneAfterAnswer: Bool
    }

    static func decisions(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(DecisionRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.selected?.isAll == true,
            client.messages?.contains(where: { $0.id == request.messageID }) == true,
            replies(to: request.messageID, in: client).isEmpty
        else { throw Failure(reason: "Expected the unanswered Decision in #all") }
        let inlineLabel = try await inlineAnswer(request, surface)

        guard let inbox = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.command, .option],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: "1", charactersIgnoringModifiers: "1", isARepeat: false, keyCode: 18),
            NSApp.mainMenu?.performKeyEquivalent(with: inbox) == true
        else { throw Failure(reason: "Option-Command-1 did not open the Inbox") }
        func entries() -> [TargetButton] {
            surface.buttons.filter { $0.accessibilityLabel()?.hasPrefix(request.question) == true }
        }
        try await wait("Read the Inbox with the Decision") {
            client.sections.current == .inbox && client.sections.rows != nil && entries().count == 1
        }
        let before = client.sections.rows?.count ?? 0
        guard let entry = entries().first, let entryLabel = entry.accessibilityLabel(),
            entryLabel.count > request.question.count,
            window.makeFirstResponder(entry), window.firstResponder === entry
        else { throw Failure(reason: "The Inbox row lacks a focusable control with its question and source") }

        try stroke(49, " ", on: entry)
        try await wait("Open the Decision from the keyboard") { surface.decisionDialog != nil }
        guard let dialog = surface.decisionDialog, dialog.accessibilityRole() == .group,
            dialog.accessibilitySubrole() == .dialog, dialog.accessibilityLabel() == request.question,
            dialog.isAccessibilityModal(), dialog.choices.map(\.title) == request.options,
            dialog.choices.indices.contains(request.optionIndex),
            dialog.choices[request.recommendedIndex].accessibilityLabel()
                == request.options[request.recommendedIndex] + " (recommended)",
            focused(in: dialog, window)
        else { throw Failure(reason: "The Decision panel lacks its question, options or initial focus") }
        let keyLoopContained = try keyLoop(of: dialog)
        let outside = surface.convert(CGPoint(x: 4, y: 4), to: surface.superview)
        guard surface.hitTest(outside) === dialog else { throw Failure(reason: "The page under the panel takes clicks") }
        let optionLabels = dialog.choices.compactMap { $0.accessibilityLabel() }
        try stroke(53, "\u{1b}", on: window.firstResponder as? NSView)
        guard surface.activeDialog == nil, window.firstResponder === entry else {
            throw Failure(reason: "Escape did not close the panel and return to its Inbox row")
        }

        try hit(entry, in: surface)
        try await wait("Open the Decision again") { surface.decisionDialog != nil }
        guard let reopened = surface.decisionDialog else { throw Failure(reason: "Missing reopened panel") }
        try hit(reopened.choices[request.optionIndex], in: surface)
        guard reopened.sending, !reopened.choices.contains(where: \.isEnabled) else {
            throw Failure(reason: "Answering did not hold the panel while sending")
        }
        try await wait("Send the answer and read the Inbox again") {
            surface.activeDialog == nil && entries().isEmpty && client.sections.rows?.count == before - 1
        }
        let remaining = client.sections.rows ?? []
        guard reopened.outcome == .answered, let next = window.firstResponder as? TargetButton,
            next.superview === surface, !next.isHiddenOrHasHiddenAncestor,
            surface.scene.controls[next.tag].action == .sectionEntry,
            remaining.contains(where: { $0.accessibilityLabel == next.accessibilityLabel() && $0.id != request.decisionID })
        else { throw Failure(reason: "Inbox focus after answer: \(String(describing: window.firstResponder)), \((window.firstResponder as? TargetButton)?.accessibilityLabel() ?? "-")") }
        let focusedEntryLabel = next.accessibilityLabel() ?? ""
        let after = client.sections.rows?.count ?? -1
        try capture(surface, to: output.appendingPathComponent("nova-inbox.png"))

        try press("Back", in: surface)
        try await wait("Return to #all with one inline reply") {
            client.selected?.isAll == true && !client.isReading && replies(to: request.messageID, in: client).count == 1
        }
        guard let reply = replies(to: request.messageID, in: client).first, reply.content == request.option,
            case .human(_, let author) = reply.author, author == client.viewerID
        else { throw Failure(reason: "The answer is not the viewer's inline reply to the Decision") }
        let row = try reveal(reply.id, content: request.option, in: surface)
        guard row.message.quote?.id == request.messageID,
            let quote = surface.transcript.rowDecorations.lazy.compactMap(\.quote).first(where: {
                $0.identifier?.rawValue == "quote/" + reply.id
            }), !quote.visibleRect.isEmpty, !quote.isHiddenOrHasHiddenAncestor
        else { throw Failure(reason: "The answer does not show its Decision quote") }
        try await wait("Stop offering an answer under the answered Decision") {
            !surface.transcript.blocks.answers.values.contains { $0.decisionID == request.decisionID }
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return DecisionReport(
            decisionID: request.decisionID, replyID: reply.id, parentID: request.messageID,
            entryLabel: entryLabel, dialogLabel: request.question, optionLabels: optionLabels,
            openBefore: before, openAfter: after,
            visibleReplies: visible(in: surface, matching: [request.option]).count,
            keyboardOpened: true, keyLoopContained: keyLoopContained, escapeRestoredFocus: true,
            focusAfterAnswer: true, focusedEntryLabel: focusedEntryLabel, quoted: true,
            quoteTitle: quote.title, quoteLabel: quote.accessibilityLabel() ?? "",
            inlineLabel: inlineLabel, inlineEscapeRestoredFocus: true, inlineGoneAfterAnswer: true)
    }

    /// The Decision's own Message opens the same panel from the keyboard without leaving #all.
    /// Escape returns to that button with the composer draft untouched.
    private static func inlineAnswer(_ request: DecisionRequest, _ surface: Surface) async throws -> String {
        let client = surface.client
        func button() -> DecisionAnswerButton? {
            surface.transcript.blocks.answers.values.first { $0.decisionID == request.decisionID }
        }
        try await wait("Offer an answer under the Decision") { button() != nil }
        try type("Keep this Decision draft", in: surface)
        let draft = client.draft.text
        guard let window = surface.window, let inline = button(), let label = inline.accessibilityLabel(),
            label == "Answer Decision: " + request.question, inline.chatID == client.chatID,
            window.makeFirstResponder(inline), window.firstResponder === inline
        else { throw Failure(reason: "The Decision Message lacks a focusable answer button") }
        try stroke(36, "\r", on: inline)
        try await wait("Open the Decision from its Message") { surface.decisionDialog != nil }
        guard let dialog = surface.decisionDialog, dialog.decision.id == request.decisionID,
            dialog.choices.map(\.title) == request.options, focused(in: dialog, window)
        else { throw Failure(reason: "The Message opened a different or unfocused Decision panel") }
        try stroke(53, "\u{1b}", on: window.firstResponder as? NSView)
        guard surface.activeDialog == nil, window.firstResponder === inline, client.selected?.isAll == true,
            client.draft.text == draft, replies(to: request.messageID, in: client).isEmpty
        else { throw Failure(reason: "Escape did not return to the Decision Message with the draft intact") }
        return label
    }

    private static func replies(to messageID: String, in client: Conversation) -> [ChatMessage] {
        client.messages?.filter { $0.reply?.parentMessageID == messageID } ?? []
    }

    /// The first responder is the panel's control, or the field editor of its answer field.
    private static func focused(in dialog: SurfaceDialog, _ window: NSWindow) -> Bool {
        guard let view = window.firstResponder as? NSView else { return false }
        let owner = (view as? NSTextView)?.delegate as? NSView ?? view
        return owner.isDescendant(of: dialog)
    }

    /// Tab from the answer field must cycle through the panel's own controls only.
    private static func keyLoop(of dialog: DecisionDialog) throws -> Bool {
        var view: NSView = dialog.answer
        for _ in 0..<12 {
            guard let next = view.nextKeyView, next.isDescendant(of: dialog) else {
                throw Failure(reason: "Tab leaves the Decision panel")
            }
            if next === dialog.answer { return true }
            view = next
        }
        throw Failure(reason: "Tab never returns to the answer field")
    }

    static func stroke(_ code: UInt16, _ characters: String, on view: NSView?) throws {
        guard let view, let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: characters, charactersIgnoringModifiers: characters,
                isARepeat: false, keyCode: code)
        else { throw Failure(reason: "Missing keyboard target for \(code)") }
        view.keyDown(with: event)
    }
}
