import AppKit
import HausModels

extension Parity {
    private struct ReferenceRequest: Decodable {
        struct Target: Decodable { let id, label, query, target: String }
        let prefix, content: String
        let captain, project: Target
    }

    struct ReferenceReport: Encodable {
        struct Link: Encodable, Equatable { let label, target: String }
        let messageID, content: String
        let links: [Link]
        let projectOpened, captainPointer, captainKeyboard: Bool
        let captainPresentation: String
        let reloaded: Bool
    }

    static func references(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(ReferenceRequest.self, from: data)
        let client = surface.client
        guard let all = client.selected, all.isAll, client.connection == .live,
            request.captain.target == "agent://" + request.captain.id,
            request.project.target == "chat://" + request.project.id, request.project.id != all.id
        else { throw Failure(reason: "References must start live in #all with typed Captain and Project targets") }
        let editor = surface.editor
        try type(request.prefix + " " + request.captain.query, in: surface)
        try await choose(request.captain.target, in: surface)
        editor.insertText(request.project.query, replacementRange: editor.selectedRange())
        try await choose(request.project.target, in: surface)
        guard client.draft.text == request.content + " ", surface.mentions.markdown(from: editor) == client.draft.text else {
            throw Failure(reason: "The composer did not serialize typed Captain and Project references")
        }
        try capture(surface, to: output.appendingPathComponent("nova-references-draft.png"))
        try chatKey(editor, 36)
        try await wait("Confirm the sent references") {
            !client.draft.sending && client.messages?.contains { $0.content == request.content } == true
        }
        let sent = client.messages?.filter { $0.content == request.content } ?? []
        guard sent.count == 1, let message = sent.first, editor.string.isEmpty else {
            throw Failure(reason: "Expected exactly one confirmed reference message and a cleared composer")
        }

        try openProject(message, request.project, in: surface)
        try await wait("Open the referenced Project from its chip") {
            client.chatID == request.project.id && !client.isReading && client.messages != nil
        }
        guard surface.scene.browser.current == nil else { throw Failure(reason: "A Project opened in the web pane") }
        try press("Back", in: surface)
        try await wait("Reload #all from the Server") {
            client.chatID == all.id && !client.isReading && client.messages?.contains { $0.id == message.id } == true
        }
        let expected = [ReferenceReport.Link(label: "@" + request.captain.label, target: request.captain.target),
                        .init(label: "#" + request.project.label, target: request.project.target)]
        try await wait("Render the reloaded Captain and Project chips") {
            (try? referenceLinks(message, in: surface)) == expected
        }
        let links = try referenceLinks(message, in: surface)

        for keyboard in [true, false] {
            try openCaptain(message, request.captain, keyboard: keyboard, in: surface)
            try await wait("Present the referenced Captain") {
                surface.openCaptainProfile?.profile?.agentID == request.captain.id
            }
            guard let panel = surface.openCaptainProfile, client.chatID == all.id else {
                throw Failure(reason: "Captain did not open over the source chat")
            }
            if !keyboard { try capture(surface, to: output.appendingPathComponent("nova.png")) }
            try hit(panel.done, in: surface)
            guard surface.openCaptainProfile == nil else { throw Failure(reason: "Captain stayed open") }
        }
        return ReferenceReport(messageID: message.id, content: message.content, links: links, projectOpened: true,
                               captainPointer: true, captainKeyboard: true, captainPresentation: "profile",
                               reloaded: true)
    }

    private static func choose(_ target: String, in surface: Surface) async throws {
        try await wait("Select \(target) in the mention picker") {
            surface.mentions.isOpen && surface.mentions.selectedOption?.id == target
        }
        try chatKey(surface.editor, 48)
        guard !surface.mentions.isOpen, surface.window?.firstResponder === surface.editor else {
            throw Failure(reason: "Tab did not insert \(target) and keep the composer focused")
        }
    }

    private static func referenceLinks(_ message: ChatMessage, in surface: Surface) throws -> [ReferenceReport.Link] {
        let view = surface.transcript.view
        guard let row = surface.transcript.rows.first(where: { $0.message.id == message.id }),
            row.message.posted != nil, let storage = view.textStorage else {
            throw Failure(reason: "The reference message is missing after reload")
        }
        var links: [ReferenceReport.Link] = []
        storage.enumerateAttribute(.link, in: row.range) { value, range, _ in
            guard let url = value as? URL else { return }
            links.append(.init(label: (storage.string as NSString).substring(with: range), target: url.absoluteString))
        }
        return links
    }

    private static func chip(_ message: ChatMessage, _ target: String, in surface: Surface) throws -> (Int, URL) {
        let view = surface.transcript.view
        guard let row = surface.transcript.rows.first(where: { $0.message.id == message.id }),
            let window = surface.window, let storage = view.textStorage else {
            throw Failure(reason: "The reference message is missing")
        }
        _ = try reveal(message.id, content: (view.string as NSString).substring(with: row.range), in: surface)
        var found: NSRange?
        storage.enumerateAttribute(.link, in: row.range) { value, range, stop in
            if (value as? URL)?.absoluteString == target { found = range; stop.pointee = true }
        }
        guard let range = found else { throw Failure(reason: "No chip for \(target)") }
        let rect = window.convertFromScreen(view.firstRect(forCharacterRange: range, actualRange: nil))
        let point = CGPoint(x: rect.midX, y: rect.midY)
        let local = view.convert(point, from: nil)
        let caret = view.characterIndexForInsertion(at: local)
        guard view.visibleRect.contains(local),
            surface.hitTest(surface.superview?.convert(point, from: nil) ?? point) === view,
            NSLocationInRange(caret, range), let url = view.messageLink(at: local, in: range),
            url.absoluteString == target
        else { throw Failure(reason: "The \(target) chip was inert or obscured") }
        return (caret, url)
    }

    private static func openProject(_ message: ChatMessage, _ project: ReferenceRequest.Target, in surface: Surface) throws {
        let (caret, url) = try chip(message, project.target, in: surface)
        surface.transcript.view.clicked(onLink: url, at: caret)
    }

    private static func openCaptain(
        _ message: ChatMessage, _ captain: ReferenceRequest.Target, keyboard: Bool, in surface: Surface
    ) throws {
        let view = surface.transcript.view
        let (caret, url) = try chip(message, captain.target, in: surface)
        guard keyboard else { return view.clicked(onLink: url, at: caret) }
        guard surface.window?.makeFirstResponder(view) == true else {
            throw Failure(reason: "Could not focus transcript text")
        }
        view.setSelectedRange(NSRange(location: caret, length: 0))
        try chatKey(view, 36)
    }
}
