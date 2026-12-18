import AppKit
import HausKit
import HausModels

extension Parity {
    static func verifyRecoveredProjectLink(
        _ surface: Surface, message: ChatMessage, target: String, label: String, draft: String
    ) async throws {
        let client = surface.client
        let view = surface.transcript.view
        guard let all = client.chats.first(where: \.isAll), all.id != message.chatID,
            target == "chat://" + all.id, let window = surface.window
        else { throw Failure(reason: "The recovery reference must identify a different Project") }

        try verifyInertProjectLinks(surface, message: message, target: target)
        for keyboard in [false, true] {
            guard let row = surface.transcript.rows.first(where: { $0.message.id == message.id }) else {
                throw Failure(reason: "The reference's posted message is missing")
            }
            let displayed = view.string as NSString
            _ = try reveal(message.id, content: displayed.substring(with: row.range), in: surface)
            let range = displayed.range(of: label, options: [], range: row.range)
            guard range.location != NSNotFound else { throw Failure(reason: "The posted Project label is missing") }
            let rect = window.convertFromScreen(view.firstRect(forCharacterRange: range, actualRange: nil))
            let point = CGPoint(x: rect.midX, y: rect.midY)
            let local = view.convert(point, from: nil)
            let caret = view.characterIndexForInsertion(at: local)
            guard view.visibleRect.contains(local),
                surface.hitTest(surface.superview?.convert(point, from: nil) ?? point) === view,
                NSLocationInRange(caret, range), let url = view.messageLink(at: local, in: range),
                url.absoluteString == target
            else { throw Failure(reason: "The posted Project link was inert or obscured") }

            if keyboard {
                guard window.makeFirstResponder(view) else { throw Failure(reason: "Could not focus transcript text") }
                view.setSelectedRange(NSRange(location: caret, length: 0))
                try chatKey(view, 36)
            } else {
                view.clicked(onLink: url, at: caret)
            }
            try await wait("Open the referenced Project in the native chat tab") {
                client.chatID == all.id && !client.isReading && client.messages != nil &&
                    surface.editor.accessibilityLabel() == "Message #all"
            }
            guard surface.scene.browser.current == nil else { throw Failure(reason: "A Project opened in the web pane") }
            try press("Back", in: surface)
            try await wait("Return to the restored draft via chat history") {
                client.chatID == message.chatID && !client.isReading && client.messages != nil &&
                    client.draft.text == draft && surface.editor.string == draft
            }
        }
    }

    private static func verifyInertProjectLinks(_ surface: Surface, message: ChatMessage, target: String) throws {
        let source = "[Agent](agent://agt_blippy) [Skill](skill://review-notes) " +
            "[Unknown](chat://cht_unknown) [Message](\(target)?thread=msg_unknown) " +
            "[Malformed](\(target)/other) [Foreign](chat://foreign.example/\(message.chatID)) " +
            "[Script](javascript:alert%281%29) " +
            "[Web](https://example.com/) [Project](\(target))"
        let projectLinks = TranscriptProjectLinks(surface.client)
        let rendered = richMarkdown(source, palette: Palette(surface.scene)) { url in
            projectLinks.projectID(for: url, in: message) != nil
        }
        var links: [String] = []
        rendered.enumerateAttribute(.link, in: NSRange(location: 0, length: rendered.length)) { value, _, _ in
            if let url = value as? URL { links.append(url.absoluteString) }
        }
        guard links == ["https://example.com/", target] else {
            throw Failure(reason: "Expected only web and verified Project targets in transcript text")
        }
    }
}
